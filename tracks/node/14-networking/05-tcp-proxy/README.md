# TCP proxy

A TCP proxy accepts connections and forwards the bytes to a fixed target, without understanding the protocol. Load balancers, database poolers, TLS terminators and `kubectl port-forward` all start from this loop. Copying bytes is easy. The hard parts are the edges: a FIN must not close the other direction, a reset must not leave a half-dead connection behind, and a slow reader must not make the proxy swallow the sender's data into memory.

## Concepts

- **Two independent directions.** A TCP connection is two byte streams. Each side can finish its stream with a FIN (a half-close) and keep reading the other stream. A proxy is therefore two pipes: client to target ("up") and target to client ("down").
- **FIN is forwarded, not acted on.** When one side sends a FIN, forward it as a FIN on the other connection and keep the reverse pipe running. A client that sends a request and then half-closes (as `nc -N` or a database client does) still expects the response.
- **Errors close both sides.** A reset (RST), a broken pipe or a failed connect means the connection is unusable. Close the peer connection too. Leaving it open leaks a file descriptor and leaves the other end waiting forever.
- **Backpressure.** If the destination cannot keep up, stop reading from the source. The kernel receive buffer then fills, TCP's window closes, and the original sender is slowed down. A proxy that keeps reading and queues the data in its own memory turns a slow client into a memory leak.
- **Shutdown.** `close` must release everything: the listener, every client connection and every target connection. Tests for servers fail silently when something is left open.

*Figure: a proxied connection is two independent pipes. A FIN travels down one pipe and the other keeps flowing. An error closes both.*

```text
            bytes up (counted)
 client ------------------------------> proxy ------------------------------> target
        <------------------------------       <------------------------------
            bytes down (counted)
```

## Your task

Edit `exercise.mjs`. Export `createProxy({ target, host = '127.0.0.1', port = 0 })` where `target` is `{ host, port }`. It returns an object with three methods:

- `await listen()` starts a `node:net` server on `host:port` and resolves with the port it is bound to (the real port when `port` is `0`).
- `stats()` returns a plain object `{ active, total, bytesUp, bytesDown }`.
- `await close()` stops listening, destroys every open client and target socket, and resolves only after all of those sockets have emitted `'close'`. Calling it twice, or before `listen()`, resolves without error.

Behavior the tests check:

1. **Forwarding.** Every accepted client connection opens one connection to `target`. Bytes are copied unchanged and in order in both directions, for any chunk sizes.
2. **Half-close.** Create both sockets with `allowHalfOpen: true`. When one side emits `'end'`, call `end()` on the other socket (a FIN) and keep the reverse direction open. A client can send a request, end its side, and still receive the full response. An upstream can send data and end its side, and the client can still send afterwards.
3. **Errors.** On an `'error'` event from either socket (reset, broken pipe, `ECONNREFUSED` while connecting), destroy both sockets. Register an `'error'` handler on every socket, because an unhandled one crashes the process. A client whose target is unreachable gets hung up on, and the proxy keeps serving later connections.
4. **Backpressure.** When `destination.write(chunk)` returns `false`, call `pause()` on the source and `resume()` it on the destination's `'drain'` event. The tests send 128 MiB through a proxy whose receiver does not read, and require that the sender is stalled far below 64 MiB. Both directions are tested. Do not use `pipe()` for this lesson: it does not propagate errors to the other side.
5. **Statistics.**
   - `bytesUp` and `bytesDown` count the bytes read from the client and from the target. They are totals over all connections and never decrease.
   - `total` counts connections for which the target connection was established. A refused target does not count.
   - `active` counts those connections that still have an open socket on either side. It goes back to `0` once both sockets are closed.
6. **Connect timing.** Use `pauseOnConnect: true` on the server so no client data is read before the target connection exists, then `resume()` the client when the target is connected. Otherwise early bytes are lost.

Tests use real loopback sockets on port `0` and no clocks. They poll `stats()` with a 5 ms sleep instead of waiting for fixed delays.

## Run

```bash
npm run node -- check 14.05
```

## Going deeper

Same lesson in [Python](../../../python/14-networking/05-tcp-proxy/README.md) and [Go](../../../go/14-networking/05-tcp-proxy/README.md). Background: [the networking part of the handbook](../../../../curriculum/networking/README.md).
