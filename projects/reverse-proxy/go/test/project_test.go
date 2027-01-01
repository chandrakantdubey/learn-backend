package reverseproxy

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"reflect"
	"regexp"
	"sort"
	"strings"
	"sync"
	"testing"
	"time"
)

var idPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{16,64}$`)

// ---------------------------------------------------------------- test backend

type record struct {
	method string
	uri    string
	header http.Header
	body   []byte
}

// testBackend is a backend whose behaviour the tests control. mode: ok, down, hang, 503.
type testBackend struct {
	name    string
	srv     *httptest.Server
	release chan struct{}

	// handler runs after the body is read; raw runs before and owns the request.
	handler func(w http.ResponseWriter, r *http.Request, rec *record)
	raw     func(w http.ResponseWriter, r *http.Request, b *testBackend)

	mu       sync.Mutex
	mode     string
	hits     int
	requests []record
}

func (b *testBackend) url() string { return b.srv.URL }

func (b *testBackend) setMode(mode string) {
	b.mu.Lock()
	b.mode = mode
	b.mu.Unlock()
}

func (b *testBackend) hitCount() int {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.hits
}

func (b *testBackend) request(i int) record {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.requests[i]
}

func newBackend(t *testing.T, name string, customize ...func(*testBackend)) *testBackend {
	t.Helper()
	b := &testBackend{name: name, mode: "ok", release: make(chan struct{})}
	for _, c := range customize {
		c(b)
	}
	b.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b.mu.Lock()
		b.hits++
		b.mu.Unlock()
		if b.raw != nil {
			b.raw(w, r, b)
			return
		}
		body, _ := io.ReadAll(r.Body)
		rec := record{method: r.Method, uri: r.RequestURI, header: r.Header.Clone(), body: body}
		rec.header.Set("Host", r.Host)
		b.mu.Lock()
		b.requests = append(b.requests, rec)
		mode := b.mode
		b.mu.Unlock()
		switch mode {
		case "down":
			panic(http.ErrAbortHandler) // close the connection without answering
		case "hang":
			select {
			case <-b.release:
			case <-r.Context().Done():
			}
			return
		case "503":
			w.Header().Set("Content-Type", "text/plain")
			w.WriteHeader(http.StatusServiceUnavailable)
			_, _ = io.WriteString(w, "unavailable")
			return
		}
		if b.handler != nil {
			b.handler(w, r, &rec)
			return
		}
		payload, _ := json.Marshal(map[string]any{"backend": name, "method": r.Method, "url": r.RequestURI, "body": string(body)})
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("X-Backend", name)
		w.Header().Set("Content-Length", fmt.Sprint(len(payload)))
		_, _ = w.Write(payload)
	}))
	t.Cleanup(func() {
		close(b.release)
		b.srv.CloseClientConnections()
		b.srv.Close()
	})
	return b
}

func withHandler(h func(w http.ResponseWriter, r *http.Request, rec *record)) func(*testBackend) {
	return func(b *testBackend) { b.handler = h }
}

func withRaw(h func(w http.ResponseWriter, r *http.Request, b *testBackend)) func(*testBackend) {
	return func(b *testBackend) { b.raw = h }
}

// deadURL returns the address of a port nothing listens on.
func deadURL(t *testing.T) string {
	t.Helper()
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := l.Addr().String()
	_ = l.Close()
	return "http://" + addr
}

// ---------------------------------------------------------------- test proxy and client

type fakeClock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *fakeClock) Advance(d time.Duration) {
	c.mu.Lock()
	c.t = c.t.Add(d)
	c.mu.Unlock()
}

type started struct {
	proxy *Proxy
	url   string
	clock *fakeClock
	t     *testing.T
}

// newProxy calls NewProxy and turns a panic (the starter) into a test failure.
func newProxy(t *testing.T, targets []string, opts ...Option) (p *Proxy, err error) {
	t.Helper()
	defer func() {
		if r := recover(); r != nil {
			t.Fatalf("NewProxy panicked: %v", r)
		}
	}()
	return NewProxy(targets, opts...)
}

func startProxy(t *testing.T, targets []string, opts ...Option) *started {
	t.Helper()
	clock := &fakeClock{t: time.Unix(1_000, 0)}
	all := append([]Option{WithClock(clock.Now), WithTimeout(400 * time.Millisecond)}, opts...)
	p, err := newProxy(t, targets, all...)
	if err != nil {
		t.Fatalf("NewProxy: %v", err)
	}
	srv := httptest.NewServer(p)
	t.Cleanup(func() {
		srv.CloseClientConnections()
		srv.Close()
	})
	return &started{proxy: p, url: srv.URL, clock: clock, t: t}
}

func (s *started) status() (out []BackendStatus) {
	s.t.Helper()
	defer func() {
		if r := recover(); r != nil {
			s.t.Fatalf("Status panicked: %v", r)
		}
	}()
	return s.proxy.Status()
}

type result struct {
	status   int
	header   http.Header
	body     []byte
	complete bool
}

func (r result) errorCode(t *testing.T) string {
	t.Helper()
	var parsed struct {
		Error struct{ Code string } `json:"error"`
	}
	if err := json.Unmarshal(r.body, &parsed); err != nil {
		t.Fatalf("body %q is not the JSON error shape: %v", r.body, err)
	}
	return parsed.Error.Code
}

type req struct {
	method  string
	path    string
	headers map[string]string
	body    []byte
}

func tryDo(base string, q req) (result, error) {
	if q.method == "" {
		q.method = http.MethodGet
	}
	if q.path == "" {
		q.path = "/"
	}
	var body io.Reader
	if q.body != nil {
		body = bytes.NewReader(q.body)
	}
	request, err := http.NewRequest(q.method, base+q.path, body)
	if err != nil {
		return result{}, err
	}
	for k, v := range q.headers {
		if strings.EqualFold(k, "Host") {
			request.Host = v
		} else {
			request.Header.Set(k, v)
		}
	}
	tr := &http.Transport{}
	defer tr.CloseIdleConnections()
	client := &http.Client{Transport: tr, Timeout: 10 * time.Second}
	resp, err := client.Do(request)
	if err != nil {
		return result{}, err
	}
	defer resp.Body.Close()
	data, readErr := io.ReadAll(resp.Body)
	return result{status: resp.StatusCode, header: resp.Header, body: data, complete: readErr == nil}, nil
}

func do(t *testing.T, base string, q req) result {
	t.Helper()
	r, err := tryDo(base, q)
	if err != nil {
		t.Fatalf("%s %s: %v", q.method, q.path, err)
	}
	return r
}

func get(t *testing.T, base string) result { return do(t, base, req{}) }

func equal(t *testing.T, name string, got, want any) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%s: got %#v, want %#v", name, got, want)
	}
}

func urls(bs ...*testBackend) []string {
	out := make([]string, len(bs))
	for i, b := range bs {
		out[i] = b.url()
	}
	return out
}

// ---------------------------------------------------------------- construction

func TestInvalidTargetsAreRejected(t *testing.T) {
	defer guard(t)
	cases := [][]string{nil, {}, {"not a url"}, {"https://secure.test"}, {"ftp://x.test"}, {"http://ok.test", ""}}
	for _, targets := range cases {
		_, err := newProxy(t, targets)
		if err == nil {
			t.Errorf("targets %q: want an error", targets)
		} else if !errors.Is(err, ErrInvalidTarget) {
			t.Errorf("targets %q: error %v does not wrap ErrInvalidTarget", targets, err)
		}
	}
}

// ---------------------------------------------------------------- balancing and forwarding

func TestRoundRobinRotatesAcrossBackendsInOrder(t *testing.T) {
	defer guard(t)
	a, b, c := newBackend(t, "a"), newBackend(t, "b"), newBackend(t, "c")
	p := startProxy(t, urls(a, b, c))
	var seen []string
	for i := 0; i < 7; i++ {
		seen = append(seen, get(t, p.url).header.Get("X-Backend"))
	}
	equal(t, "order", seen, []string{"a", "b", "c", "a", "b", "c", "a"})
}

func TestConcurrentRequestsAreSpreadEvenly(t *testing.T) {
	defer guard(t)
	a, b := newBackend(t, "a"), newBackend(t, "b")
	p := startProxy(t, urls(a, b))
	var wg sync.WaitGroup
	for i := 0; i < 40; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, _ = tryDo(p.url, req{})
		}()
	}
	wg.Wait()
	if a.hitCount() != 20 || b.hitCount() != 20 {
		t.Fatalf("hits: a=%d b=%d, want 20 each", a.hitCount(), b.hitCount())
	}
}

func TestMethodPathQueryBodyAndStatusAreForwarded(t *testing.T) {
	defer guard(t)
	a := newBackend(t, "a", withHandler(func(w http.ResponseWriter, r *http.Request, rec *record) {
		w.Header().Set("Content-Type", "text/plain")
		w.Header().Set("Location", "/made/1")
		w.WriteHeader(http.StatusCreated)
		fmt.Fprintf(w, "got %d bytes", len(rec.body))
	}))
	p := startProxy(t, urls(a))
	r := do(t, p.url, req{method: "POST", path: "/orders/1?x=1&y=%20z", headers: map[string]string{"Content-Type": "application/json"}, body: []byte(`{"hello":"world"}`)})
	equal(t, "status", r.status, 201)
	equal(t, "location", r.header.Get("Location"), "/made/1")
	equal(t, "body", string(r.body), "got 17 bytes")
	first := a.request(0)
	equal(t, "forwarded", []string{first.method, first.uri, string(first.body)}, []string{"POST", "/orders/1?x=1&y=%20z", `{"hello":"world"}`})
}

func TestUpstreamStatusCodesAndBodiesPassThroughUnchanged(t *testing.T) {
	defer guard(t)
	a := newBackend(t, "a", withHandler(func(w http.ResponseWriter, r *http.Request, rec *record) {
		code := 500
		if rec.uri == "/missing" {
			code = 404
		}
		w.Header().Set("Content-Type", "text/plain")
		w.WriteHeader(code)
		fmt.Fprintf(w, "status %d", code)
	}))
	p := startProxy(t, urls(a))
	equal(t, "404", do(t, p.url, req{path: "/missing"}).status, 404)
	equal(t, "500 body", string(do(t, p.url, req{path: "/boom"}).body), "status 500")
	st := p.status()
	equal(t, "failures (404 and 500 are not health failures)", []int{st[0].Failures}, []int{0})
}

func TestHeadRequestsKeepTheContentLengthAndHaveNoBody(t *testing.T) {
	defer guard(t)
	a := newBackend(t, "a", withHandler(func(w http.ResponseWriter, r *http.Request, rec *record) {
		w.Header().Set("Content-Length", "1234")
		w.WriteHeader(http.StatusOK)
	}))
	p := startProxy(t, urls(a))
	r := do(t, p.url, req{method: "HEAD"})
	equal(t, "status", r.status, 200)
	equal(t, "content-length", r.header.Get("Content-Length"), "1234")
	equal(t, "body length", len(r.body), 0)
}

func TestLargeBodiesAreStreamedIntactInBothDirections(t *testing.T) {
	defer guard(t)
	payload := make([]byte, 6*1024*1024)
	for i := range payload {
		payload[i] = byte(i*31 + (i >> 8))
	}
	sum := sha256.Sum256(payload)
	digest := hex.EncodeToString(sum[:])
	a := newBackend(t, "a", withHandler(func(w http.ResponseWriter, r *http.Request, rec *record) {
		h := sha256.Sum256(rec.body)
		w.Header().Set("X-Hash", hex.EncodeToString(h[:]))
		w.Header().Set("Content-Length", fmt.Sprint(len(rec.body)))
		_, _ = w.Write(rec.body)
	}))
	p := startProxy(t, urls(a), WithTimeout(5*time.Second))
	r := do(t, p.url, req{method: "PUT", path: "/blob", body: payload})
	equal(t, "upstream hash", r.header.Get("X-Hash"), digest)
	back := sha256.Sum256(r.body)
	equal(t, "response hash", hex.EncodeToString(back[:]), digest)
}

func TestRequestBodiesAreStreamedNotBuffered(t *testing.T) {
	defer guard(t)
	firstSeen := make(chan struct{})
	a := newBackend(t, "a", withRaw(func(w http.ResponseWriter, r *http.Request, b *testBackend) {
		head := make([]byte, 5)
		if _, err := io.ReadFull(r.Body, head); err != nil {
			return
		}
		close(firstSeen)
		rest, _ := io.ReadAll(r.Body)
		payload, _ := json.Marshal(map[string]any{"head": string(head), "rest": len(rest)})
		w.Header().Set("Content-Length", fmt.Sprint(len(payload)))
		_, _ = w.Write(payload)
	}))
	p := startProxy(t, urls(a), WithTimeout(5*time.Second))

	pr, pw := io.Pipe()
	request, _ := http.NewRequest("POST", p.url+"/upload", pr)
	request.ContentLength = 1005
	early := make(chan bool, 1)
	go func() {
		_, _ = pw.Write([]byte("hello"))
		select {
		case <-firstSeen:
			early <- true
		case <-time.After(2 * time.Second):
			early <- false
		}
		_, _ = pw.Write(bytes.Repeat([]byte("x"), 1000))
		_ = pw.Close()
	}()
	tr := &http.Transport{}
	defer tr.CloseIdleConnections()
	resp, err := (&http.Client{Transport: tr, Timeout: 10 * time.Second}).Do(request)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	var got struct {
		Head string
		Rest int
	}
	if err := json.NewDecoder(resp.Body).Decode(&got); err != nil {
		t.Fatal(err)
	}
	if !<-early {
		t.Fatal("the backend must receive the first bytes before the upload ends")
	}
	equal(t, "body", got, struct {
		Head string
		Rest int
	}{"hello", 1000})
}

func TestResponsesStreamTheFirstChunkArrivesLongBeforeTheBackendFinishes(t *testing.T) {
	defer guard(t)
	a := newBackend(t, "a", withRaw(func(w http.ResponseWriter, r *http.Request, b *testBackend) {
		w.Header().Set("Content-Type", "text/plain")
		w.WriteHeader(http.StatusOK)
		for _, part := range []string{"one ", "two ", "three"} {
			_, _ = io.WriteString(w, part)
			w.(http.Flusher).Flush()
			select {
			case <-time.After(150 * time.Millisecond):
			case <-r.Context().Done():
				return
			}
		}
	}))
	p := startProxy(t, urls(a))
	started := time.Now()
	resp, err := http.Get(p.url)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	one := make([]byte, 1)
	if _, err := io.ReadFull(resp.Body, one); err != nil {
		t.Fatal(err)
	}
	if elapsed := time.Since(started); elapsed > 120*time.Millisecond {
		t.Fatalf("first chunk after %v", elapsed)
	}
}

// ---------------------------------------------------------------- headers

func TestHopByHopRequestHeadersAreRemovedIncludingOnesNamedByConnection(t *testing.T) {
	defer guard(t)
	a := newBackend(t, "a")
	p := startProxy(t, urls(a))
	do(t, p.url, req{headers: map[string]string{
		"Connection": "keep-alive, x-secret", "Keep-Alive": "timeout=5", "X-Secret": "hide-me", "TE": "trailers",
		"Proxy-Authorization": "Basic abc", "Upgrade": "h2c", "X-Custom": "keep-me", "Accept": "text/plain",
	}})
	h := a.request(0).header
	for _, name := range []string{"Keep-Alive", "X-Secret", "Te", "Proxy-Authorization", "Upgrade"} {
		if v := h.Get(name); v != "" {
			t.Errorf("%s = %q, want it removed", name, v)
		}
	}
	equal(t, "x-custom", h.Get("X-Custom"), "keep-me")
	equal(t, "accept", h.Get("Accept"), "text/plain")
}

func TestHopByHopResponseHeadersAreRemovedSetCookieRepeatsSurvive(t *testing.T) {
	defer guard(t)
	// net/http rewrites the Connection header of its own responses, so write the bytes by hand.
	a := newBackend(t, "a", withRaw(func(w http.ResponseWriter, r *http.Request, b *testBackend) {
		conn, rw, err := w.(http.Hijacker).Hijack()
		if err != nil {
			return
		}
		defer conn.Close()
		_, _ = io.WriteString(rw, "HTTP/1.1 200 OK\r\nConnection: x-private\r\nX-Private: secret\r\nKeep-Alive: timeout=5\r\n"+
			"Set-Cookie: a=1; HttpOnly\r\nSet-Cookie: b=2; Secure\r\nX-Public: yes\r\nContent-Length: 2\r\n\r\nok")
		_ = rw.Flush()
	}))
	p := startProxy(t, urls(a))
	r := get(t, p.url)
	equal(t, "x-private", r.header.Get("X-Private"), "")
	equal(t, "keep-alive", r.header.Get("Keep-Alive"), "")
	equal(t, "x-public", r.header.Get("X-Public"), "yes")
	equal(t, "set-cookie", r.header.Values("Set-Cookie"), []string{"a=1; HttpOnly", "b=2; Secure"})
}

func TestHostIsRewrittenToTheBackendForwardingHeadersDescribeTheClient(t *testing.T) {
	defer guard(t)
	a := newBackend(t, "a")
	p := startProxy(t, urls(a))
	do(t, p.url, req{headers: map[string]string{"Host": "shop.example.com", "Via": "1.0 edge"}})
	h := a.request(0).header
	equal(t, "host", h.Get("Host"), strings.TrimPrefix(a.url(), "http://"))
	equal(t, "x-forwarded-host", h.Get("X-Forwarded-Host"), "shop.example.com")
	equal(t, "x-forwarded-proto", h.Get("X-Forwarded-Proto"), "http")
	equal(t, "x-forwarded-for", h.Get("X-Forwarded-For"), "127.0.0.1")
	equal(t, "via", h.Get("Via"), "1.0 edge, 1.1 proxy")
	equal(t, "response via", get(t, p.url).header.Get("Via"), "1.1 proxy")
}

func TestASpoofedXForwardedForIsReplacedUnlessTheProxyIsToldToTrustIt(t *testing.T) {
	defer guard(t)
	a := newBackend(t, "a")
	strict := startProxy(t, urls(a))
	do(t, strict.url, req{headers: map[string]string{"X-Forwarded-For": "6.6.6.6"}})
	equal(t, "strict", a.request(0).header.Get("X-Forwarded-For"), "127.0.0.1")
	trusting := startProxy(t, urls(a), WithTrustForwarded(true))
	do(t, trusting.url, req{headers: map[string]string{"X-Forwarded-For": "6.6.6.6, 7.7.7.7"}})
	equal(t, "trusting", a.request(1).header.Get("X-Forwarded-For"), "6.6.6.6, 7.7.7.7, 127.0.0.1")
}

func TestXRequestIDGeneratedPreservedWhenValidReplacedWhenInvalidEchoed(t *testing.T) {
	defer guard(t)
	a := newBackend(t, "a")
	p := startProxy(t, urls(a))
	generated := get(t, p.url).header.Get("X-Request-Id")
	if !idPattern.MatchString(generated) {
		t.Fatalf("generated id %q", generated)
	}
	equal(t, "backend saw the same id", a.request(0).header.Get("X-Request-Id"), generated)
	kept := do(t, p.url, req{headers: map[string]string{"X-Request-Id": "req-123_ABC"}})
	equal(t, "kept", kept.header.Get("X-Request-Id"), "req-123_ABC")
	bad := do(t, p.url, req{headers: map[string]string{"X-Request-Id": "has spaces & junk"}})
	if !idPattern.MatchString(bad.header.Get("X-Request-Id")) {
		t.Fatalf("replacement id %q", bad.header.Get("X-Request-Id"))
	}
	if generated == get(t, p.url).header.Get("X-Request-Id") {
		t.Fatal("generated ids must differ between requests")
	}
}

// ---------------------------------------------------------------- failures

func TestADeadBackendGives502WithAJSONError(t *testing.T) {
	defer guard(t)
	p := startProxy(t, []string{deadURL(t)})
	r := get(t, p.url)
	equal(t, "status", r.status, 502)
	equal(t, "code", r.errorCode(t), "bad_gateway")
	if !strings.Contains(r.header.Get("Content-Type"), "json") {
		t.Fatalf("content type %q", r.header.Get("Content-Type"))
	}
}

func TestABackendThatNeverAnswersGives504AfterTheTimeout(t *testing.T) {
	defer guard(t)
	a := newBackend(t, "a")
	a.setMode("hang")
	p := startProxy(t, urls(a), WithTimeout(150*time.Millisecond))
	started := time.Now()
	r := do(t, p.url, req{method: "POST", body: []byte("x")})
	equal(t, "status", r.status, 504)
	equal(t, "code", r.errorCode(t), "gateway_timeout")
	if time.Since(started) > 1500*time.Millisecond {
		t.Fatalf("took %v", time.Since(started))
	}
}

func TestGetIsRetriedOnAnotherBackendPostIsNot(t *testing.T) {
	defer guard(t)
	dead := deadURL(t)
	good := newBackend(t, "good")
	p := startProxy(t, []string{dead, good.url()}, WithFailureThreshold(100))
	g := get(t, p.url)
	equal(t, "get status", g.status, 200)
	equal(t, "get backend", g.header.Get("X-Backend"), "good")
	p2 := startProxy(t, []string{dead, good.url()}, WithFailureThreshold(100))
	post := do(t, p2.url, req{method: "POST", body: []byte("payload")})
	if post.status != 502 {
		t.Fatalf("the POST must not be replayed on the healthy backend, got %d", post.status)
	}
	equal(t, "good hits (only the earlier GET)", good.hitCount(), 1)
}

func TestMaxRetriesBoundsTheNumberOfExtraAttempts(t *testing.T) {
	defer guard(t)
	dead1, dead2 := deadURL(t), deadURL(t)
	good := newBackend(t, "good")
	targets := []string{dead1, dead2, good.url()}
	none := startProxy(t, targets, WithMaxRetries(0), WithFailureThreshold(100))
	equal(t, "0 retries", get(t, none.url).status, 502)
	one := startProxy(t, targets, WithMaxRetries(1), WithFailureThreshold(100))
	equal(t, "1 retry", get(t, one.url).status, 502)
	two := startProxy(t, targets, WithMaxRetries(2), WithFailureThreshold(100))
	equal(t, "2 retries", get(t, two.url).status, 200)
}

func TestAnUpstream503OnAGetIsRetriedElsewhereWithNowhereToGoItIsReturned(t *testing.T) {
	defer guard(t)
	sick := newBackend(t, "sick")
	sick.setMode("503")
	good := newBackend(t, "good")
	p := startProxy(t, urls(sick, good))
	r := get(t, p.url)
	equal(t, "status and backend", []string{fmt.Sprint(r.status), r.header.Get("X-Backend")}, []string{"200", "good"})
	alone := startProxy(t, urls(sick))
	r2 := get(t, alone.url)
	equal(t, "status", r2.status, 503)
	equal(t, "body", string(r2.body), "unavailable")
}

func TestABackendThatDiesMidResponseBreaksTheClientConnection(t *testing.T) {
	defer guard(t)
	a := newBackend(t, "a", withRaw(func(w http.ResponseWriter, r *http.Request, b *testBackend) {
		w.Header().Set("Content-Length", "1000")
		w.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(w, "partial")
		w.(http.Flusher).Flush()
		time.Sleep(30 * time.Millisecond)
		panic(http.ErrAbortHandler)
	}))
	p := startProxy(t, urls(a))
	complete, length := false, 0
	if r, err := tryDo(p.url, req{}); err == nil {
		complete, length = r.complete, len(r.body)
	}
	if complete {
		t.Fatal("the client must see a broken response, not a success")
	}
	if length >= 1000 {
		t.Fatalf("received %d bytes", length)
	}
}

// ---------------------------------------------------------------- passive health checking

func TestConsecutiveFailuresEjectABackendTrafficMovesToTheOthers(t *testing.T) {
	defer guard(t)
	bad := newBackend(t, "bad")
	bad.setMode("down")
	good := newBackend(t, "good")
	p := startProxy(t, urls(bad, good), WithMaxRetries(0), WithFailureThreshold(3))
	var statuses []int
	for i := 0; i < 6; i++ {
		statuses = append(statuses, get(t, p.url).status)
	}
	equal(t, "statuses", statuses, []int{502, 200, 502, 200, 502, 200})
	st := p.status()
	equal(t, "bad", st[0], BackendStatus{Target: bad.url(), Healthy: false, Failures: 3, EjectedUntil: p.clock.Now().Add(10 * time.Second)})
	equal(t, "good", st[1], BackendStatus{Target: good.url(), Healthy: true, Failures: 0})
	before := bad.hitCount()
	for i := 0; i < 6; i++ {
		equal(t, "status", get(t, p.url).status, 200)
	}
	equal(t, "an ejected backend receives no traffic", bad.hitCount(), before)
	equal(t, "good hits", good.hitCount(), 3+6)
}

func TestASuccessInBetweenResetsTheFailureCounter(t *testing.T) {
	defer guard(t)
	flaky := newBackend(t, "flaky")
	other := newBackend(t, "other")
	p := startProxy(t, urls(flaky, other), WithMaxRetries(0), WithFailureThreshold(2))
	for _, mode := range []string{"down", "ok", "down", "ok", "down"} {
		flaky.setMode(mode)
		get(t, p.url)
		get(t, p.url)
	}
	if !p.status()[0].Healthy {
		t.Fatal("alternating failures must not eject the backend")
	}
}

func TestAfterTheCooldownFailureReEjectsAtOnceSuccessRestoresIt(t *testing.T) {
	defer guard(t)
	flaky := newBackend(t, "flaky")
	flaky.setMode("down")
	good := newBackend(t, "good")
	p := startProxy(t, urls(flaky, good), WithMaxRetries(0), WithFailureThreshold(2), WithCooldown(5*time.Second))
	for i := 0; i < 4; i++ {
		get(t, p.url)
	}
	if p.status()[0].Healthy {
		t.Fatal("want ejected after two failures")
	}

	p.clock.Advance(4999 * time.Millisecond)
	if p.status()[0].Healthy {
		t.Fatal("still ejected 1 ms before the cooldown ends")
	}
	p.clock.Advance(time.Millisecond)
	if !p.status()[0].Healthy {
		t.Fatal("eligible again after the cooldown")
	}
	before := flaky.hitCount()
	statuses := []int{get(t, p.url).status, get(t, p.url).status}
	sort.Ints(statuses)
	equal(t, "statuses", statuses, []int{200, 502})
	equal(t, "flaky hits", flaky.hitCount(), before+1)
	if p.status()[0].Healthy {
		t.Fatal("a single failure re-ejects it")
	}
	equal(t, "ejectedUntil", p.status()[0].EjectedUntil, p.clock.Now().Add(5*time.Second))

	flaky.setMode("ok")
	p.clock.Advance(5 * time.Second)
	for i := 0; i < 4; i++ {
		get(t, p.url)
	}
	s0 := p.status()[0]
	equal(t, "restored", []any{s0.Healthy, s0.Failures}, []any{true, 0})
}

func TestWhenEveryBackendIsEjectedTheProxyAnswers503WithoutContactingAny(t *testing.T) {
	defer guard(t)
	a, b := newBackend(t, "a"), newBackend(t, "b")
	a.setMode("down")
	b.setMode("down")
	p := startProxy(t, urls(a, b), WithMaxRetries(0), WithFailureThreshold(1))
	get(t, p.url)
	get(t, p.url)
	hits := a.hitCount() + b.hitCount()
	r := get(t, p.url)
	equal(t, "status", r.status, 503)
	equal(t, "code", r.errorCode(t), "no_healthy_upstream")
	equal(t, "hits", a.hitCount()+b.hitCount(), hits)
}

func TestUpstream5xxStatusesCountAsFailuresForHealthOtherStatusesDoNot(t *testing.T) {
	defer guard(t)
	sick := newBackend(t, "sick")
	sick.setMode("503")
	good := newBackend(t, "good")
	p := startProxy(t, urls(sick, good), WithMaxRetries(0), WithFailureThreshold(2))
	for i := 0; i < 4; i++ {
		get(t, p.url)
	}
	if p.status()[0].Healthy {
		t.Fatal("two upstream 503s must eject the backend")
	}
}

// ---------------------------------------------------------------- disconnects

func TestWhenTheClientDisconnectsTheUpstreamRequestIsCancelled(t *testing.T) {
	defer guard(t)
	upstreamClosed := make(chan struct{})
	a := newBackend(t, "a", withRaw(func(w http.ResponseWriter, r *http.Request, b *testBackend) {
		defer close(upstreamClosed)
		w.Header().Set("Content-Type", "text/plain")
		w.WriteHeader(http.StatusOK)
		_, _ = io.WriteString(w, "start")
		w.(http.Flusher).Flush()
		tick := time.NewTicker(30 * time.Millisecond)
		defer tick.Stop()
		for {
			select {
			case <-r.Context().Done():
				return
			case <-b.release:
				return
			case <-tick.C:
				if _, err := io.WriteString(w, "."); err != nil {
					return
				}
				w.(http.Flusher).Flush()
			}
		}
	}))
	p := startProxy(t, urls(a))
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	request, _ := http.NewRequestWithContext(ctx, "GET", p.url, nil)
	tr := &http.Transport{}
	defer tr.CloseIdleConnections()
	resp, err := (&http.Client{Transport: tr, Timeout: 10 * time.Second}).Do(request)
	if err != nil {
		t.Fatal(err)
	}
	one := make([]byte, 1)
	if _, err := io.ReadFull(resp.Body, one); err != nil {
		t.Fatal(err)
	}
	cancel()
	resp.Body.Close()
	select {
	case <-upstreamClosed:
	case <-time.After(2 * time.Second):
		t.Fatal("the backend must see the connection close")
	}
}

func TestAClientThatDisconnectsMidUploadDoesNotCrashTheProxy(t *testing.T) {
	defer guard(t)
	a := newBackend(t, "a")
	p := startProxy(t, urls(a))
	conn, err := net.Dial("tcp", strings.TrimPrefix(p.url, "http://"))
	if err != nil {
		t.Fatal(err)
	}
	_, _ = conn.Write(append([]byte("POST / HTTP/1.1\r\nHost: x\r\nContent-Length: 1000000\r\n\r\n"), bytes.Repeat([]byte("x"), 1000)...))
	time.Sleep(30 * time.Millisecond)
	conn.Close()
	time.Sleep(50 * time.Millisecond)
	equal(t, "status", get(t, p.url).status, 200)
}
