# Connection pool

Opening a connection is expensive: a TCP handshake, often a TLS handshake, and for a database a login. A client that opens a new connection per request wastes that time and can exhaust the server's connection limit. A connection pool keeps a bounded set of open connections and lends them out. The hard parts are the limits and the failures: what happens when every connection is busy, when an idle connection was closed by the server or a firewall, and when the application shuts down while connections are still lent out.

## Concepts

- **Acquire and release.** `acquire()` lends a connection and `release()` returns it. A connection is owned by exactly one caller between the two calls.
- **Bounded size.** The pool never holds more than `max_size` connections, counting idle ones, lent ones and ones still being created. Callers beyond that wait in a first-in, first-out queue.
- **Acquire timeout.** A caller that waits too long fails with an error instead of hanging. Without it, one stuck query can block every request.
- **Idle timeout.** Servers, load balancers and NAT gateways drop connections that sit idle. A pool closes connections that were idle longer than `idle_timeout` so it does not hand out a dead one.
- **Health check on borrow.** An idle connection can still be dead. A cheap `validate(conn)` check (for example "is the stream still open?") runs before an idle connection is lent.
- **Broken connections are discarded.** If a caller saw an I/O error, the connection is in an unknown state. Returning it to the idle list would pass the problem to the next caller, so the caller releases it with the error and the pool destroys it.
- **Graceful close.** Closing stops new acquires, fails callers still waiting, closes idle connections and waits for lent ones to come back.

*Figure: one acquire, top to bottom. Idle connections are checked first, then a new one is created if there is room, otherwise the caller waits.*

```text
acquire()
  |
  +-- idle connection? --yes--> too old or validate() fails? --yes--> destroy it, look again
  |                                      |
  |                                      no --> lend it
  no
  |
  +-- size < max_size? --yes--> create() --> lend it
  |
  no --> wait in the queue (fails with PoolTimeoutError after acquire_timeout)
```

## Your task

Implement `Pool` in `exercise.py`. It is built on `asyncio`. `PoolTimeoutError` and `PoolClosedError` (both subclasses of `Exception`) are provided.

```python
Pool(create, destroy=None, validate=None, max_size=10, acquire_timeout=1.0,
     idle_timeout=30.0, now=time.monotonic, set_timer=None)
```

| Argument | Meaning |
|---|---|
| `create` | Required. Called with no arguments, returns a connection. May be a coroutine function or a plain function. |
| `destroy` | `destroy(conn)` closes a connection (coroutine function or plain). Optional. Exceptions it raises are ignored. |
| `validate` | `validate(conn)` returns a truthy value for a healthy connection (coroutine function or plain). An exception or a falsy result means unhealthy. |
| `max_size` | Maximum number of connections. |
| `acquire_timeout` | Seconds `acquire()` may wait. |
| `idle_timeout` | Maximum idle seconds. |
| `now` | Clock in seconds. |
| `set_timer` | `set_timer(fn, seconds)` calls `fn()` after `seconds` and returns a zero-argument function that cancels it. The default (`_real_timer`) is provided. Tests pass a fake, so nothing waits. |

Connections can be any object, including ones that are not hashable. Track lent connections by identity (`id(conn)`).

Methods:

- `await acquire()` returns a connection.
  - Idle connections are used before creating new ones, **most recently released first**.
  - Before lending an idle connection, destroy it and try the next one if it has been idle for `idle_timeout` or longer (`now() - released_at >= idle_timeout`), or if `validate` is set and reports it unhealthy. Idle time counts from the moment of `release`, not from creation.
  - If there is no idle connection and fewer than `max_size` connections exist, call `create()`. A connection that is being created already counts toward `max_size`. Newly created connections are not validated.
  - Otherwise the caller queues. Waiters are served in **first-in, first-out** order.
  - A waiter that has waited `acquire_timeout` is removed from the queue and fails with `PoolTimeoutError`. Call `set_timer(fn, acquire_timeout)` once for every `acquire()`, and cancel the timer as soon as the call settles (the timeout also covers a slow `create()`). A timed-out caller must never receive a connection afterwards.
  - If the awaiting task is cancelled, it leaves the queue and must not receive a connection. A connection that was on its way is put back.
  - If `create()` raises, that `acquire()` raises the same exception and the slot is freed.
  - After `close()` was called, raise `PoolClosedError`.
- `release(conn, error=None)` gives a connection back. It is a regular (not `async`) method.
  - If `conn` is not currently lent out (released twice, or never from this pool), raise `ValueError` with a message containing `not checked out` and change nothing.
  - If `error` is not `None`, destroy the connection instead of reusing it. The slot is free only after `destroy()` has finished; then the next waiter, if any, gets a new connection. Because `release` is not `async`, run the destroy as a background task.
  - Otherwise, if someone is waiting, hand the connection directly to the oldest waiter (no validation, it was just in use). If nobody waits, store it as idle and remember `now()`.
- `await evict_idle()` returns the number of idle connections destroyed because they were idle for `idle_timeout` or longer. Applications call it from a timer; the pool has no background timer of its own.
- `await close()`:
  - Fails every caller that is still waiting, including one whose `create()` is in progress, with `PoolClosedError`.
  - Destroys all idle connections.
  - Connections that are lent out are destroyed when they are released.
  - Returns when every connection has been destroyed. Calling `close()` again is allowed and waits for the same thing.
  - A connection whose `create()` finishes after `close()` is destroyed right away.
- `stats` (a property) returns `{"size": ..., "idle": ..., "in_use": ..., "waiting": ...}`: all connections including ones being created or destroyed, idle ones, lent ones, and queued callers.

## Run

```bash
npm run py -- check 14.03
```

## Going deeper

The same lesson in other languages: [JavaScript](../../../node/14-networking/03-connection-pool/README.md), [Go](../../../go/14-networking/03-connection-pool/README.md). Handbook part: [Networking](../../../../curriculum/networking/README.md).
