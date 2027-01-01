// Package reverseproxy is a reverse proxy and load balancer built on net/http.
// Do not use httputil.ReverseProxy: building it is the exercise. See ../README.md.
package reverseproxy

import (
	"errors"
	"net/http"
	"time"
)

// ErrInvalidTarget is wrapped by the error NewProxy returns for a bad target list.
var ErrInvalidTarget = errors.New("reverseproxy: invalid target")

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

// Proxy is an http.Handler that balances requests over its backends.
type Proxy struct {
	cfg config
	// add your own state here: backends, a mutex, a round-robin cursor, a transport
}

// NewProxy validates the targets (http://host:port origins) and builds the proxy.
// Invalid targets return an error wrapping ErrInvalidTarget.
func NewProxy(targets []string, opts ...Option) (*Proxy, error) {
	panic("TODO: NewProxy")
}

// ServeHTTP forwards the request to a backend.
func (p *Proxy) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	panic("TODO: ServeHTTP")
}

// Status lists the backends in target order.
func (p *Proxy) Status() []BackendStatus {
	panic("TODO: Status")
}
