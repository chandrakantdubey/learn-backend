// Package reverseproxy is a reverse proxy and load balancer built on net/http
// without httputil.ReverseProxy.
package reverseproxy

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// ErrInvalidTarget is wrapped by the error NewProxy returns for a bad target list.
var ErrInvalidTarget = errors.New("reverseproxy: invalid target")

var hopByHop = []string{"Connection", "Keep-Alive", "Proxy-Authenticate", "Proxy-Authorization", "Te", "Trailer", "Transfer-Encoding", "Upgrade", "Proxy-Connection"}

var requestIDPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

// BackendStatus describes one upstream in the pool.
type BackendStatus struct {
	Target       string
	Healthy      bool
	Failures     int
	EjectedUntil time.Time // zero unless currently ejected
}

type config struct {
	now              func() time.Time
	failureThreshold int
	cooldown         time.Duration
	timeout          time.Duration
	maxRetries       int
	trustForwarded   bool
}

// Option configures NewProxy.
type Option func(*config)

// WithClock injects the clock used for ejection and cooldown (default time.Now).
func WithClock(now func() time.Time) Option { return func(c *config) { c.now = now } }

// WithFailureThreshold sets the consecutive failures that eject a backend (default 3).
func WithFailureThreshold(n int) Option { return func(c *config) { c.failureThreshold = n } }

// WithCooldown sets how long an ejected backend gets no traffic (default 10s).
func WithCooldown(d time.Duration) Option { return func(c *config) { c.cooldown = d } }

// WithTimeout bounds one upstream attempt until response headers arrive (default 5s).
func WithTimeout(d time.Duration) Option { return func(c *config) { c.timeout = d } }

// WithMaxRetries sets the extra attempts for GET, HEAD and OPTIONS (default 1).
func WithMaxRetries(n int) Option { return func(c *config) { c.maxRetries = n } }

// WithTrustForwarded keeps an incoming X-Forwarded-For and appends the client IP.
func WithTrustForwarded(trust bool) Option { return func(c *config) { c.trustForwarded = trust } }

type backend struct {
	target       string
	host         string // value for the Host header and the request URL
	failures     int
	ejectedUntil time.Time
}

// Proxy is an http.Handler that balances requests over its backends.
type Proxy struct {
	cfg       config
	transport *http.Transport

	mu       sync.Mutex
	backends []*backend
	cursor   int
}

// NewProxy validates the targets (http://host:port origins) and builds the proxy.
func NewProxy(targets []string, opts ...Option) (*Proxy, error) {
	cfg := config{now: time.Now, failureThreshold: 3, cooldown: 10 * time.Second, timeout: 5 * time.Second, maxRetries: 1}
	for _, opt := range opts {
		opt(&cfg)
	}
	if len(targets) == 0 {
		return nil, fmt.Errorf("%w: targets must not be empty", ErrInvalidTarget)
	}
	p := &Proxy{
		cfg: cfg,
		transport: &http.Transport{
			DisableKeepAlives:  true,
			DisableCompression: true,
		},
	}
	for _, target := range targets {
		u, err := url.Parse(target)
		if err != nil || u.Scheme != "http" || u.Hostname() == "" {
			return nil, fmt.Errorf("%w: %q (only http://host[:port] is supported)", ErrInvalidTarget, target)
		}
		host := u.Host
		if u.Port() == "80" {
			host = strings.TrimSuffix(host, ":80")
		}
		p.backends = append(p.backends, &backend{target: target, host: host})
	}
	return p, nil
}

func (p *Proxy) ejected(b *backend) bool { return b.ejectedUntil.After(p.cfg.now()) }

func (p *Proxy) pick(tried map[int]bool) (int, *backend) {
	p.mu.Lock()
	defer p.mu.Unlock()
	n := len(p.backends)
	for i := 0; i < n; i++ {
		index := (p.cursor + i) % n
		b := p.backends[index]
		if p.ejected(b) || tried[index] {
			continue
		}
		p.cursor = (index + 1) % n
		return index, b
	}
	return -1, nil
}

func (p *Proxy) hasAlternative(tried map[int]bool) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	for i, b := range p.backends {
		if !p.ejected(b) && !tried[i] {
			return true
		}
	}
	return false
}

func (p *Proxy) fail(b *backend) {
	p.mu.Lock()
	defer p.mu.Unlock()
	b.failures++
	if b.failures >= p.cfg.failureThreshold {
		b.ejectedUntil = p.cfg.now().Add(p.cfg.cooldown)
	}
}

func (p *Proxy) succeed(b *backend) {
	p.mu.Lock()
	defer p.mu.Unlock()
	b.failures = 0
	b.ejectedUntil = time.Time{}
}

// Status lists the backends in target order.
func (p *Proxy) Status() []BackendStatus {
	p.mu.Lock()
	defer p.mu.Unlock()
	out := make([]BackendStatus, len(p.backends))
	for i, b := range p.backends {
		s := BackendStatus{Target: b.target, Healthy: !p.ejected(b), Failures: b.failures}
		if p.ejected(b) {
			s.EjectedUntil = b.ejectedUntil
		}
		out[i] = s
	}
	return out
}

// ---------------------------------------------------------------- headers

func removeHopByHop(h http.Header) {
	for _, value := range h.Values("Connection") {
		for _, token := range strings.Split(value, ",") {
			if token = strings.TrimSpace(token); token != "" {
				h.Del(token)
			}
		}
	}
	for _, name := range hopByHop {
		h.Del(name)
	}
}

func appendVia(existing []string) string {
	if len(existing) == 0 {
		return "1.1 proxy"
	}
	return strings.Join(existing, ", ") + ", 1.1 proxy"
}

func newRequestID() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return base64.RawURLEncoding.EncodeToString(b)
}

func (p *Proxy) requestHeaders(r *http.Request, b *backend, requestID string) http.Header {
	h := r.Header.Clone()
	removeHopByHop(h)
	ip, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		ip = r.RemoteAddr
	}
	ip = strings.TrimPrefix(ip, "::ffff:")
	incoming := r.Header.Values("X-Forwarded-For")
	h.Del("X-Forwarded-For")
	if p.cfg.trustForwarded && len(incoming) > 0 {
		h.Set("X-Forwarded-For", strings.Join(incoming, ", ")+", "+ip)
	} else {
		h.Set("X-Forwarded-For", ip)
	}
	h.Set("X-Forwarded-Proto", "http")
	h.Set("X-Forwarded-Host", r.Host)
	h.Set("Via", appendVia(r.Header.Values("Via")))
	h.Set("X-Request-Id", requestID)
	if _, ok := h["User-Agent"]; !ok {
		h["User-Agent"] = []string{""} // stop the transport adding its own
	}
	return h
}

func writeJSONError(w http.ResponseWriter, status int, code, message string) {
	body, _ := json.Marshal(map[string]any{"error": map[string]string{"code": code, "message": message}})
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Content-Length", fmt.Sprint(len(body)))
	w.WriteHeader(status)
	_, _ = w.Write(body)
}

// ---------------------------------------------------------------- one attempt

// idleTimer fires cancel when nothing happened for d; touch() restarts it.
type idleTimer struct {
	mu      sync.Mutex
	timer   *time.Timer
	d       time.Duration
	stopped bool
	fired   atomic.Bool
}

func newIdleTimer(d time.Duration, cancel context.CancelFunc) *idleTimer {
	t := &idleTimer{d: d}
	t.timer = time.AfterFunc(d, func() {
		t.fired.Store(true)
		cancel()
	})
	return t
}

func (t *idleTimer) touch() {
	t.mu.Lock()
	defer t.mu.Unlock()
	if !t.stopped {
		t.timer.Reset(t.d)
	}
}

func (t *idleTimer) stop() {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.stopped = true
	t.timer.Stop()
}

// clientBody reports progress and remembers a read error from the client side.
type clientBody struct {
	r         io.ReadCloser
	timer     *idleTimer
	clientErr atomic.Bool
}

func (c *clientBody) Read(b []byte) (int, error) {
	n, err := c.r.Read(b)
	if n > 0 {
		c.timer.touch()
	}
	if err != nil && err != io.EOF {
		c.clientErr.Store(true)
	}
	return n, err
}

func (c *clientBody) Close() error { return nil }

type attemptKind int

const (
	kindConnect attemptKind = iota
	kindTimeout
	kindClientGone
)

func (p *Proxy) attempt(r *http.Request, b *backend, headers http.Header, withBody bool) (*http.Response, context.CancelFunc, attemptKind, error) {
	ctx, cancel := context.WithCancel(r.Context())
	timer := newIdleTimer(p.cfg.timeout, cancel)

	u, err := url.ParseRequestURI(r.RequestURI)
	if err != nil {
		cancel()
		timer.stop()
		return nil, nil, kindConnect, err
	}
	u.Scheme, u.Host = "http", b.host

	var body io.Reader
	var cb *clientBody
	if withBody && r.Body != nil && r.Body != http.NoBody {
		cb = &clientBody{r: r.Body, timer: timer}
		body = cb
	}
	out, err := http.NewRequestWithContext(ctx, r.Method, u.String(), body)
	if err != nil {
		cancel()
		timer.stop()
		return nil, nil, kindConnect, err
	}
	out.Header = headers
	out.Host = b.host
	if body != nil {
		out.ContentLength = r.ContentLength // -1 keeps the chunked framing
		if r.ContentLength == 0 {
			out.Body = http.NoBody
		}
	}

	resp, err := p.transport.RoundTrip(out)
	timer.stop()
	if err != nil {
		cancel()
		switch {
		case timer.fired.Load():
			return nil, nil, kindTimeout, err
		case r.Context().Err() != nil || (cb != nil && cb.clientErr.Load()):
			return nil, nil, kindClientGone, err
		}
		return nil, nil, kindConnect, err
	}
	return resp, cancel, kindConnect, nil
}

// ---------------------------------------------------------------- handler

func (p *Proxy) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	retryable := r.Method == http.MethodGet || r.Method == http.MethodHead || r.Method == http.MethodOptions
	requestID := r.Header.Get("X-Request-Id")
	if !requestIDPattern.MatchString(requestID) {
		requestID = newRequestID()
	}

	tried := map[int]bool{}
	var lastKind attemptKind
	attempts := 0
	for {
		index, b := p.pick(tried)
		if b == nil {
			break
		}
		tried[index] = true
		attempts++

		resp, cancel, kind, err := p.attempt(r, b, p.requestHeaders(r, b, requestID), !retryable)
		if err != nil {
			if kind == kindClientGone {
				return
			}
			p.fail(b)
			lastKind = kind
			if !retryable || attempts > p.cfg.maxRetries {
				break
			}
			continue
		}

		if resp.StatusCode == http.StatusBadGateway || resp.StatusCode == http.StatusServiceUnavailable || resp.StatusCode == http.StatusGatewayTimeout {
			p.fail(b)
			if retryable && attempts <= p.cfg.maxRetries && p.hasAlternative(tried) {
				_ = resp.Body.Close()
				cancel()
				lastKind = kindConnect
				continue
			}
		} else {
			p.succeed(b)
		}
		p.relay(w, r, resp, cancel, requestID)
		return
	}

	switch {
	case len(tried) == 0:
		writeJSONError(w, http.StatusServiceUnavailable, "no_healthy_upstream", "No healthy upstream is available")
	case lastKind == kindTimeout:
		writeJSONError(w, http.StatusGatewayTimeout, "gateway_timeout", "The upstream did not respond in time")
	default:
		writeJSONError(w, http.StatusBadGateway, "bad_gateway", "The upstream request failed")
	}
}

// relay streams the upstream response to the client. Once the status line is
// out, an upstream failure can only be reported by aborting the connection.
func (p *Proxy) relay(w http.ResponseWriter, r *http.Request, resp *http.Response, cancel context.CancelFunc, requestID string) {
	defer cancel()
	defer resp.Body.Close()

	header := w.Header()
	for name, values := range resp.Header {
		header[name] = append([]string(nil), values...)
	}
	removeHopByHop(header)
	header.Set("Via", appendVia(resp.Header.Values("Via")))
	header.Set("X-Request-Id", requestID)
	if _, ok := header["Content-Type"]; !ok {
		header["Content-Type"] = nil // no sniffing: pass through what the upstream sent
	}
	w.WriteHeader(resp.StatusCode)
	if r.Method == http.MethodHead {
		return
	}

	flusher := http.NewResponseController(w)
	buf := make([]byte, 32*1024)
	for {
		n, err := resp.Body.Read(buf)
		if n > 0 {
			if _, werr := w.Write(buf[:n]); werr != nil {
				return // the client went away; the deferred cancel stops the upstream
			}
			_ = flusher.Flush()
		}
		if err == io.EOF {
			return
		}
		if err != nil {
			if r.Context().Err() != nil {
				return
			}
			panic(http.ErrAbortHandler) // upstream died mid-body: break the client connection
		}
	}
}
