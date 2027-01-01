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

Edit `exercise.py`. It provides the `Stats` dataclass. Implement:

- `async start_proxy(target_host, target_port, host="127.0.0.1", port=0) -> Proxy` starts an `asyncio` server on `host:port` and returns the running proxy.
- `Proxy.port` is the port the proxy is bound to (the real port when `port` is `0`).
- `Proxy.stats() -> Stats` returns `Stats(active, total, bytes_up, bytes_down)`. It is a frozen dataclass, so tests compare it with `==`.
- `await Proxy.close()` stops listening, aborts every open client and target connection (`transport.abort()`), cancels the handler tasks and returns when everything is closed. Calling it twice is harmless.

Use `asyncio.open_connection` and the stream API (`StreamReader`, `StreamWriter`).

Behavior the tests check:

1. **Forwarding.** Every accepted client connection opens one connection to the target. Bytes are copied unchanged and in order in both directions.
2. **Half-close.** When `reader.read()` returns `b""` (EOF) in one direction, call `writer.write_eof()` on the other connection and keep the reverse direction running. A client that sends a request and calls `write_eof()` still receives the full response. An upstream that sends data and calls `write_eof()` does not stop the client from sending.
3. **Errors.** A `ConnectionResetError`, `BrokenPipeError` or other `OSError` in either direction closes both connections. A failed connect to the target closes the client connection, and the proxy keeps serving later connections. Tests reset connections with `SO_LINGER` set to zero.
4. **Backpressure.** After `writer.write(data)` always `await writer.drain()` before reading the next chunk from the source. The tests send 128 MiB through a proxy whose receiver does not read, and require that the sender stalls far below 64 MiB. Both directions are tested. Read in chunks of at most 64 KiB.
5. **Statistics.**
   - `bytes_up` and `bytes_down` count the bytes read from the client and from the target. They are totals over all connections and never decrease.
   - `total` counts connections for which the target connection was established. A refused target does not count.
   - `active` counts those connections whose handler has not finished. It goes back to `0` after both directions are done or one failed.

Tests use real loopback sockets on port `0` with `unittest.IsolatedAsyncioTestCase` and no clocks. They poll `stats()` with a 5 ms sleep instead of waiting for fixed delays.

## Run

```bash
npm run py -- check 14.05
```

## Going deeper

Same lesson in [Node.js](../../../node/14-networking/05-tcp-proxy/README.md) and [Go](../../../go/14-networking/05-tcp-proxy/README.md). Background: [the networking part of the handbook](../../../../curriculum/networking/README.md).
