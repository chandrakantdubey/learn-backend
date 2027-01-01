# Connection pool

Opening a connection is expensive: a TCP handshake, often a TLS handshake, and for a database a login. A client that opens a new connection per request wastes that time and can exhaust the server's connection limit. A connection pool keeps a bounded set of open connections and lends them out. The hard parts are the limits and the failures: what happens when every connection is busy, when an idle connection was closed by the server or a firewall, and when the application shuts down while connections are still lent out.

## Concepts

- **Acquire and release.** `acquire()` lends a connection and `release()` returns it. A connection is owned by exactly one caller between the two calls.
- **Bounded size.** The pool never holds more than `max` connections, counting idle ones, lent ones and ones still being created. Callers beyond that wait in a first-in, first-out queue.
- **Acquire timeout.** A caller that waits too long fails with an error instead of hanging. Without it, one stuck query can block every request.
- **Idle timeout.** Servers, load balancers and NAT gateways drop connections that sit idle. A pool closes connections that were idle longer than `idleTimeoutMs` so it does not hand out a dead one.
- **Health check on borrow.** An idle connection can still be dead. A cheap `validate(conn)` check (for example "is the socket still writable?") runs before an idle connection is lent.
- **Broken connections are discarded.** If a caller saw an I/O error, the connection is in an unknown state. Returning it to the idle list would pass the problem to the next caller, so the caller releases it with the error and the pool destroys it.
- **Graceful close.** Closing stops new acquires, fails callers still waiting, closes idle connections and waits for lent ones to come back.

*Figure: one acquire, left to right. Idle connections are checked first, then a new one is created if there is room, otherwise the caller waits.*

```text
acquire()
  |
  +-- idle connection? --yes--> too old or validate() fails? --yes--> destroy it, look again
  |                                      |
  |                                      no --> lend it
  no
  |
  +-- size < max? --yes--> create() --> lend it
  |
  no --> wait in the queue (fails with PoolTimeoutError after acquireTimeoutMs)
```

## Your task

Implement `createPool(options)` in `exercise.mjs`. `PoolTimeoutError` (`code: 'POOL_TIMEOUT'`) and `PoolClosedError` (`code: 'POOL_CLOSED'`) are provided.

Options (all the time sources are injectable so tests never wait):

| Option | Default | Meaning |
|---|---|---|
| `create` | required | `async () => conn`. Opens a connection. |
| `destroy` | no-op | `async (conn) => void`. Closes a connection. Errors it throws are ignored. |
| `validate` | none | `async (conn) => boolean`. Truthy means healthy. A throw or a falsy result means unhealthy. |
| `max` | `10` | Maximum number of connections. |
| `acquireTimeoutMs` | `1000` | How long `acquire()` may wait. |
| `idleTimeoutMs` | `30000` | Maximum idle time. |
| `now` | `Date.now` | Clock in milliseconds. |
| `setTimer` | real timers | `(fn, ms) => cancel`. Calls `fn` after `ms` and returns a function that cancels it. |

The pool object has:

- `acquire()` returns a promise for a connection.
  - Idle connections are used before creating new ones, **most recently released first**.
  - Before lending an idle connection, destroy it and try the next one if it has been idle for `idleTimeoutMs` or longer (`now() - releasedAt >= idleTimeoutMs`), or if `validate` is set and reports it unhealthy. Idle time counts from the moment of `release`, not from creation.
  - If there is no idle connection and fewer than `max` connections exist, call `create()`. A connection that is being created already counts toward `max`. Newly created connections are not validated.
  - Otherwise the caller queues. Waiters are served in **first-in, first-out** order.
  - A waiter that has waited `acquireTimeoutMs` is removed from the queue and rejected with `PoolTimeoutError`. Call `setTimer(fn, acquireTimeoutMs)` once for every `acquire()`, and cancel the timer as soon as the call settles (the timeout also covers a slow `create()`). A timed-out caller must never receive a connection afterwards.
  - If `create()` rejects, reject that `acquire()` with the same error and free the slot.
  - After `close()` was called, reject with `PoolClosedError`.
- `release(conn, err)` gives a connection back. It is synchronous.
  - If `conn` is not currently lent out (released twice, or never from this pool), throw an `Error` whose message contains `not checked out` and change nothing.
  - If `err` is truthy, destroy the connection instead of reusing it. The slot is free only after `destroy()` has finished; then the next waiter, if any, gets a new connection.
  - Otherwise, if someone is waiting, hand the connection directly to the oldest waiter (no validation, it was just in use). If nobody waits, store it as idle and remember `now()`.
- `evictIdle()` returns a promise for the number of idle connections destroyed because they were idle for `idleTimeoutMs` or longer. Applications call it from a timer; the pool has no background timer of its own.
- `close()` returns a promise.
  - Reject every caller that is still waiting, including one whose `create()` is in progress, with `PoolClosedError`.
  - Destroy all idle connections.
  - Connections that are lent out are destroyed when they are released.
  - The promise resolves when every connection has been destroyed. Calling `close()` again is allowed and waits for the same thing.
  - A connection whose `create()` finishes after `close()` is destroyed right away.
- `stats` (a getter) returns `{ size, idle, inUse, waiting }`: all connections including ones being created or destroyed, idle ones, lent ones, and queued callers.

## Run

```bash
npm run node -- check 14.03
```

## Going deeper

The same lesson in other languages: [Python](../../../python/14-networking/03-connection-pool/README.md), [Go](../../../go/14-networking/03-connection-pool/README.md). Handbook part: [Networking](../../../../curriculum/networking/README.md).
