# Reverse proxy in Python

Specification: [../README.md](../README.md). The specification's "What to build" section uses JavaScript names; this page maps them to Python.

```bash
npm run project -- reverse-proxy --lang python              # against your starter
npm run project -- reverse-proxy --lang python --reference  # against the reference
```

Edit `starter/reverse_proxy.py`. The tests run `python3 -m unittest` with `test/` as the working directory.

## API

```python
create_proxy(
    targets,                     # list of "http://host:port" origins
    *,
    now=...,                     # () -> float, milliseconds (default time.time() * 1000)
    failure_threshold=3,
    cooldown_ms=10_000,
    timeout_ms=5000,
    max_retries=1,
    trust_forwarded=False,
) -> Proxy
```

| Specification (JavaScript) | Python |
|---|---|
| `createProxy({ ... })` | `create_proxy(targets, *, ...)` with snake_case keyword options |
| `failureThreshold`, `cooldownMs`, `timeoutMs`, `maxRetries`, `trustForwarded` | `failure_threshold`, `cooldown_ms`, `timeout_ms`, `max_retries`, `trust_forwarded` |
| `{ server, pool }` | `Proxy(handler, pool)` dataclass |
| `server` (an `http.Server`, not listening) | `handler`: a `BaseHTTPRequestHandler` subclass. The tests pass it to `ThreadingHTTPServer(("127.0.0.1", 0), proxy.handler)` |
| `pool.status()` | `pool.status()` returns a list of `BackendStatus(target, healthy, failures, ejected_until)` |
| `ejectedUntil` (`null` unless ejected) | `ejected_until` (`None` unless ejected, else `now() + cooldown_ms`) |
| `TypeError` for invalid targets | `TypeError` |

Invalid targets: an empty list, `None`, a string instead of a list, and any entry that is not an `http://host:port` origin (`https://`, `ftp://`, empty string, no scheme).

## Notes

- Use `http.client.HTTPConnection` for the upstream request and `http.server` for the client side. Both are blocking, so each request runs in its own thread (`ThreadingHTTPServer`). Guard the pool state with a `threading.Lock`.
- `http.server` gives you headers with their original case and allows repeats. Use `headers.get_all("Set-Cookie")` and `getheaders()` on the upstream response so repeated headers survive.
- Set `protocol_version = "HTTP/1.1"` on the handler so chunked responses and keep-alive work. Write chunked bodies yourself (`hex(len)\r\n data \r\n`, ending with `0\r\n\r\n`), and flush after each chunk to stream.
- `HTTPConnection(host, port, timeout=timeout_ms / 1000)` bounds connect and each read. Catch `socket.timeout`/`TimeoutError` to tell a timeout (504) from a connection error (502).
- The clock is in milliseconds so the tests can move it without sleeping.
- To notice that the client went away while you wait for the upstream, watch the client socket (`select`) from a helper thread, and close the upstream connection.
- To destroy the client connection after the upstream died mid-response, set `self.close_connection = True` and close the socket (`self.connection.shutdown(socket.SHUT_RDWR)`) instead of ending the chunked body.
