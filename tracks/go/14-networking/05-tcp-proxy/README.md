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

Edit `exercise.go`. It provides the `Stats` struct and the `Proxy` type. Implement:

- `StartProxy(listenAddr, targetAddr string) (*Proxy, error)` listens on `listenAddr` (for example `"127.0.0.1:0"`) and starts accepting connections in a goroutine. It returns the listen error if there is one.
- `(*Proxy).Addr() string` returns the listener's address with the real port.
- `(*Proxy).Stats() Stats` returns `Stats{Active, Total int; BytesUp, BytesDown int64}`. It is safe to call from any goroutine while connections are running (tests run with `-race`).
- `(*Proxy).Close() error` closes the listener and every open client and target connection, then waits until every goroutine the proxy started has exited. Calling it a second time returns `nil`.

Behavior the tests check:

1. **Forwarding.** Every accepted client connection dials `targetAddr` (use a dial timeout). Bytes are copied unchanged and in order in both directions.
2. **Half-close.** Use `*net.TCPConn`. When a copy in one direction ends with a clean EOF (`io.Copy` returned a `nil` error), call `CloseWrite()` on the destination and keep the reverse direction running. A client that sends a request and calls `CloseWrite()` still receives the full response. An upstream that sends data and calls `CloseWrite()` does not stop the client from sending.
3. **Errors.** If a copy fails with an error (for example a connection reset), close both connections, which also unblocks the other direction. A failed dial closes the client connection, and the proxy keeps serving later connections. Tests reset connections with `SetLinger(0)` followed by `Close()`.
4. **Backpressure.** Copy with `io.Copy` or a read/write loop with a single fixed buffer. Do not put a channel or an unbounded slice between the reader and the writer. The tests send 128 MiB through a proxy whose receiver does not read, and require that the sender stalls far below 64 MiB. Both directions are tested.
5. **Statistics.**
   - `BytesUp` and `BytesDown` count the bytes written to the target and to the client. They are totals over all connections, updated as data flows (use `sync/atomic`).
   - `Total` counts connections for which the dial to the target succeeded. A refused target does not count.
   - `Active` counts those connections whose handler is still running. It goes back to `0` after both directions are done or one failed.
6. **No leaks.** Track every connection so `Close` can close it, including connections accepted while `Close` is running. Every connection is closed when its handler returns.

Tests use real loopback sockets on port `0` and no clocks. They poll `Stats()` with a 5 ms sleep instead of waiting for fixed delays.

## Run

```bash
npm run go -- check 14.05
```

## Going deeper

Same lesson in [Node.js](../../../node/14-networking/05-tcp-proxy/README.md) and [Python](../../../python/14-networking/05-tcp-proxy/README.md). Background: [the networking part of the handbook](../../../../curriculum/networking/README.md).
