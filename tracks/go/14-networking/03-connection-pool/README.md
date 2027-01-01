# Connection pool

Opening a connection is expensive: a TCP handshake, often a TLS handshake, and for a database a login. A client that opens a new connection per request wastes that time and can exhaust the server's connection limit. A connection pool keeps a bounded set of open connections and lends them out. The hard parts are the limits and the failures: what happens when every connection is busy, when an idle connection was closed by the server or a firewall, and when the application shuts down while connections are still lent out.

## Concepts

- **Acquire and release.** `Acquire` lends a connection and `Release` returns it. A connection is owned by exactly one caller between the two calls.
- **Bounded size.** The pool never holds more than `Max` connections, counting idle ones, lent ones and ones still being created. Callers beyond that wait in a first-in, first-out queue.
- **Acquire timeout.** A caller that waits too long fails with an error instead of hanging. Without it, one stuck query can block every request.
- **Idle timeout.** Servers, load balancers and NAT gateways drop connections that sit idle. A pool closes connections that were idle longer than `IdleTimeout` so it does not hand out a dead one.
- **Health check on borrow.** An idle connection can still be dead. A cheap `Validate(conn)` check (for example "does a read report end of stream?") runs before an idle connection is lent.
- **Broken connections are discarded.** If a caller saw an I/O error, the connection is in an unknown state. Returning it to the idle list would pass the problem to the next caller, so the caller releases it with the error and the pool destroys it.
- **Graceful close.** Closing stops new acquires, fails callers still waiting, closes idle connections and waits for lent ones to come back.

*Figure: one acquire, top to bottom. Idle connections are checked first, then a new one is created if there is room, otherwise the caller waits.*

```text
Acquire()
  |
  +-- idle connection? --yes--> too old or Validate fails? --yes--> destroy it, look again
  |                                      |
  |                                      no --> lend it
  no
  |
  +-- size < Max? --yes--> Create() --> lend it
  |
  no --> wait in the queue (fails with ErrTimeout after AcquireTimeout)
```

## Your task

Implement the generic `Pool[T comparable]` in `exercise.go`. The errors, `Config`, `Stats` and `realAfterFunc` are provided. `T` is comparable so the pool can tell which connections are lent out (`net.Conn` values and pointers both qualify).

```go
type Config[T comparable] struct {
	Create         func() (T, error)
	Destroy        func(T)          // optional
	Validate       func(T) bool     // optional
	Max            int              // 0 means 10
	AcquireTimeout time.Duration    // 0 means 1s
	IdleTimeout    time.Duration    // 0 means 30s
	Now            func() time.Time // nil means time.Now
	AfterFunc      func(d time.Duration, f func()) (stop func()) // nil means realAfterFunc
}

func NewPool[T comparable](cfg Config[T]) *Pool[T]
func (p *Pool[T]) Acquire(ctx context.Context) (T, error)
func (p *Pool[T]) Release(conn T, err error) error
func (p *Pool[T]) EvictIdle() int
func (p *Pool[T]) Close() error
func (p *Pool[T]) Stats() Stats
```

`NewPool` applies the defaults (a zero `Max`, `AcquireTimeout` or `IdleTimeout`, a nil `Now` or `AfterFunc`) and creates no connections. `AfterFunc(d, f)` calls `f` in its own goroutine after `d` and returns a function that cancels it. Tests pass a fake, so nothing waits.

- `Acquire(ctx)` returns a connection.
  - Idle connections are used before creating new ones, **most recently released first**.
  - Before lending an idle connection, destroy it and try the next one if it has been idle for `IdleTimeout` or longer (`Now().Sub(releasedAt) >= IdleTimeout`), or if `Validate` is set and returns false. Idle time counts from the moment of `Release`, not from creation.
  - If there is no idle connection and fewer than `Max` connections exist, call `Create`. A connection that is being created already counts toward `Max`. Newly created connections are not validated.
  - Otherwise the caller queues. Waiters are served in **first-in, first-out** order.
  - A waiter that has waited `AcquireTimeout` is removed from the queue and gets `ErrTimeout`. Call `AfterFunc(AcquireTimeout, ...)` once for every `Acquire`, and call the returned stop function as soon as `Acquire` returns (the timeout also covers a slow `Create`). A timed-out caller must never receive a connection afterwards.
  - If `ctx` is done first, leave the queue and return `ctx.Err()`.
  - If `Create` returns an error, that `Acquire` returns the same error and the slot is freed.
  - After `Close` was called, return `ErrClosed`.
- `Release(conn, err)` gives a connection back and blocks only while `Destroy` runs.
  - If `conn` is not currently lent out (released twice, or never from this pool), return `ErrNotCheckedOut` and change nothing.
  - If `err` is not nil, call `Destroy` instead of reusing the connection. The slot is free only after `Destroy` has returned; then the next waiter, if any, gets a new connection.
  - Otherwise, if someone is waiting, hand the connection directly to the oldest waiter (no validation, it was just in use). If nobody waits, store it as idle and remember `Now()`.
- `EvictIdle()` destroys idle connections that were idle for `IdleTimeout` or longer and returns how many. Applications call it from a ticker; the pool has no background goroutine of its own.
- `Close()`:
  - Fails every caller that is still waiting, including one whose `Create` is in progress, with `ErrClosed`.
  - Destroys all idle connections.
  - Connections that are lent out are destroyed when they are released.
  - Returns nil when every connection has been destroyed. Calling `Close` again is allowed and waits for the same thing. A `sync.Cond` is a good fit.
  - A connection whose `Create` returns after `Close` is destroyed right away.
- `Stats()` returns `Size` (all connections including ones being created or destroyed), `Idle`, `InUse` and `Waiting`.

The pool must be safe for concurrent use and pass `go test -race`. Do not hold the mutex while calling `Create`, `Destroy` or `Validate`.

## Run

```bash
npm run go -- check 14.03
```

## Going deeper

The same lesson in other languages: [JavaScript](../../../node/14-networking/03-connection-pool/README.md), [Python](../../../python/14-networking/03-connection-pool/README.md). Handbook part: [Networking](../../../../curriculum/networking/README.md).
