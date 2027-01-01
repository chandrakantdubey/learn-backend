# Reverse proxy and load balancer

Build the front door of a web service: an HTTP reverse proxy that spreads requests across several backends, keeps working when some of them fail, and forwards everything correctly (streaming bodies, headers, client disconnects). This is what nginx, HAProxy, Envoy and every cloud load balancer do.

## Background

A **reverse proxy** accepts client requests and forwards them to one of several **upstream** servers, then relays the response. Clients only know the proxy.

```text
client ──► proxy ──┬──► backend A
                   ├──► backend B
                   └──► backend C
```

What makes a correct proxy hard:

- **Hop-by-hop headers** describe a single connection, not the message, and must not be forwarded: `Connection`, `Keep-Alive`, `Proxy-Authenticate`, `Proxy-Authorization`, `TE`, `Trailer`, `Transfer-Encoding`, `Upgrade`, plus any header *named by the `Connection` header* (for example `Connection: close, X-Foo` makes `X-Foo` hop-by-hop too). Forwarding them breaks framing or leaks per-connection state.
- **Forwarding headers** tell the backend about the real client: `X-Forwarded-For` (client IP), `X-Forwarded-Proto`, `X-Forwarded-Host`, and `Via`. A client can send these headers itself, so a proxy at the edge must **overwrite** them rather than trust them, otherwise any client can spoof its IP. Only append when the proxy sits behind another trusted proxy.
- **Streaming.** Do not buffer bodies. Pipe request to upstream and upstream to response so a 5 GB upload or a slow event stream works with constant memory, and let backpressure flow end to end.
- **Failure handling.** Connection refused, resets and timeouts are normal. Answer `502 Bad Gateway` (upstream failed) or `504 Gateway Timeout` (upstream too slow), and stop sending traffic to a backend that keeps failing (**passive health checking**, a form of circuit breaker: eject after N consecutive failures, retry after a cooldown).
- **Retries are only safe for requests that can be repeated.** Retry `GET`, `HEAD` and `OPTIONS` (no body, idempotent) on another backend; never replay a `POST`, its body was already consumed and the first attempt may have succeeded.
- **Client disconnects.** If the client goes away, stop the upstream work too, or slow backends accumulate abandoned requests.

*Figure: the proxy picks a healthy upstream, streams the request through, and retries an idempotent request on the next upstream when a connection fails. Upstreams that fail health checks are ejected until they recover.*

```mermaid
flowchart LR
    C["client"] --> PX["reverse proxy"]
    PX --> LB{"next healthy upstream<br>(round robin)"}
    LB --> U1["upstream 1"]
    LB --> U2["upstream 2"]
    LB -.-> U3["upstream 3: ejected"]
    U1 -- "connection refused" --> RETRY{"idempotent and<br>retries left?"}
    RETRY -- "yes" --> U2
    RETRY -- "no" --> E502["502 Bad Gateway"]
    HC["health checker"] -. "probe, eject, readmit" .-> U3
```

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- reverse-proxy`).

`createProxy({ targets, now = Date.now, failureThreshold = 3, cooldownMs = 10000, timeoutMs = 5000, maxRetries = 1, trustForwarded = false })` returns `{ server, pool }`. `server` is an `http.Server` that is not listening. `targets` is a non-empty array of `http://host:port` origins (anything else throws `TypeError`).

1. **Round robin** over eligible backends: each new request goes to the next backend after the previously chosen one.
2. **Forwarding.** Same method, path and query. Request headers: remove hop-by-hop headers (including those named in `Connection`), set `Host` to the chosen backend's `host:port`, set `X-Forwarded-Host` to the original `Host`, `X-Forwarded-Proto: http`, `X-Forwarded-For` to the client's IP (without an `::ffff:` prefix); with `trustForwarded` an incoming `X-Forwarded-For` is kept and the client IP appended (`a, b`), otherwise it is replaced. Append `1.1 proxy` to `Via` (keeping an existing value: `1.0 x, 1.1 proxy`). Add an `X-Request-Id`: keep the incoming one when it matches `/^[A-Za-z0-9_-]{1,64}$/`, otherwise generate one (16 random bytes as base64url). Response: status code, headers (hop-by-hop removed, repeated `Set-Cookie` preserved), `Via` appended, and the same `X-Request-Id`.
3. **Streaming** in both directions with backpressure (`stream.pipeline`).
4. **Failures.** A connection error or no response headers within `timeoutMs` is a failure of that attempt, as is an upstream `502`, `503` or `504`. Consecutive failures on one backend count; at `failureThreshold` it is **ejected** until `now() + cooldownMs`. An ejected backend gets no traffic. When its cooldown has passed it is eligible again: one more failure ejects it again immediately, a success resets its counter. Any non-failure response resets the counter (including `404` and `500`).
5. **Retries.** For `GET`, `HEAD` and `OPTIONS` a failed attempt is retried on a different eligible backend, up to `maxRetries` extra attempts. If the last failure was a retryable upstream `5xx`, return that response. Other methods are never retried.
6. **Errors to the client** (JSON `{ "error": { "code": "...", "message": "..." } }`): `502 bad_gateway` after connection failures, `504 gateway_timeout` after a timeout, `503 no_healthy_upstream` when every backend is ejected (do not contact any). An upstream that dies **after** sending response headers cannot be turned into an error status: destroy the client connection.
7. **Disconnects.** When the client closes early, destroy the upstream request/response.
8. `pool.status()` returns `[{ target, healthy, failures, ejectedUntil }]` in target order (`ejectedUntil` is `null` unless currently ejected).

## Tips

- `http.request({ hostname, port, method, path, headers })` gives you the upstream request; `res`/`req` are streams, so `pipeline(req, upstreamReq)` and `pipeline(upstreamRes, res)`.
- Header names from Node are lower-case. Build the outgoing header object from `req.headers`, then delete.
- To tell a timeout from a connection error, mark the error you create when `upstreamReq.setTimeout` fires.
- Choose the backend, try it, and on failure loop; keep a `Set` of backends already tried for this request.
- Test with real servers on port 0, and a backend that you can switch between "ok" and "destroy the socket".

## Stretch goals

Active health checks (periodic `GET /health`), weighted and least-connections balancing, sticky sessions, `Upgrade: websocket` proxying (hand the socket over with the `upgrade` event), TLS termination, request and response size limits, rate limiting per client (lesson 05.05), caching with `ETag` (lesson 04.07), a config file with routes by path or host.
