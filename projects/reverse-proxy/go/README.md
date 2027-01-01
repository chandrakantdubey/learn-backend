# Reverse proxy in Go

Specification: [../README.md](../README.md). The specification's "What to build" section uses JavaScript names; this page maps them to Go.

```bash
npm run project -- reverse-proxy --lang go              # against your starter
npm run project -- reverse-proxy --lang go --reference  # against the reference
```

Edit `starter/proxy.go` (package `reverseproxy`). The runner copies the files into a scratch module and runs `go test -race`.

**Do not use `net/http/httputil.ReverseProxy`.** Building the proxy is the exercise. Use `net/http` (`http.Client`/`http.Transport`, `http.ResponseWriter`, `http.Flusher`) and `io`.

## API

```go
var ErrInvalidTarget error

type BackendStatus struct {
    Target       string
    Healthy      bool
    Failures     int
    EjectedUntil time.Time // zero unless currently ejected
}

type Option func(*config)
func WithClock(now func() time.Time) Option
func WithFailureThreshold(n int) Option     // default 3
func WithCooldown(d time.Duration) Option   // default 10s
func WithTimeout(d time.Duration) Option    // default 5s
func WithMaxRetries(n int) Option           // default 1
func WithTrustForwarded(trust bool) Option  // default false

func NewProxy(targets []string, opts ...Option) (*Proxy, error)
func (p *Proxy) ServeHTTP(w http.ResponseWriter, r *http.Request)
func (p *Proxy) Status() []BackendStatus
```

| Specification (JavaScript) | Go |
|---|---|
| `createProxy({ targets, ... })` | `NewProxy(targets, opts...)` with functional options |
| `{ server, pool }` | `*Proxy`, an `http.Handler`. Serve it with `http.Server` or `httptest.NewServer` |
| `TypeError` for invalid targets | error wrapping `ErrInvalidTarget` (`errors.Is`) |
| `now` (ms) | `WithClock(func() time.Time)` |
| `cooldownMs`, `timeoutMs` | `WithCooldown`, `WithTimeout` (`time.Duration`) |
| `pool.status()` | `p.Status()` |
| `ejectedUntil: null` | zero `time.Time` |

## Notes

- Tie the upstream request to `r.Context()` (`http.NewRequestWithContext`). When the client disconnects the context is cancelled and the upstream request stops. For the per-attempt timeout, use `context.WithTimeout` (or `Transport.ResponseHeaderTimeout`) until response headers arrive, and do not apply it to the body.
- Remove hop-by-hop headers, including those listed in `Connection`, yourself: `net/http` does not do it. Use `Header.Values("Set-Cookie")` and `Header.Add` to keep repeats.
- Stream with `io.Copy` and call `Flush` (from `http.Flusher`) after each write so the first chunk reaches the client early. Send the request body as the outgoing request's `Body` without reading it first.
- If the upstream fails after you sent headers, you cannot change the status. Abort the client connection with `panic(http.ErrAbortHandler)`.
- Set a `Transport` of your own (`DisableCompression: true`, so the body passes through untouched). A request with a non-nil body of unknown length is sent chunked.
- Guard the backend list and round-robin cursor with a `sync.Mutex`; handlers run concurrently.
- Go's client adds `Accept-Encoding` and `User-Agent` on its own. Pass through what the client sent, and set `User-Agent` to the incoming value (or the empty string) to avoid a default.
