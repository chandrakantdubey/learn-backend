# SaaS auth service in Python

Specification: [../README.md](../README.md). Edit `starter/auth_service.py`.

```bash
npm run project -- auth-service --lang python              # your code
npm run project -- auth-service --lang python --reference  # the reference solution
```

## API

Standard library only: `http.server`, `sqlite3`, `hashlib`, `hmac`, `secrets`, `json`, `threading`.

| Specification (JavaScript) | Python |
|---|---|
| `base32Encode(buffer)` | `base32_encode(data: bytes) -> str`, no padding |
| `base32Decode(text)` | `base32_decode(text: str) -> bytes`; ignores padding, whitespace and case; raises `ValueError` on any other character |
| `hotp(secret, counter, digits)` | `hotp(secret: bytes, counter: int, digits: int = 6) -> str` |
| `totp(secret, timeMs, { step, digits })` | `totp(secret: bytes, time_ms: int, step: int = 30, digits: int = 6) -> str` |
| `createApp({ db, mailer, now, secret, passwordCost, baseUrl, appName })` | `create_app(db, mailer, now=None, secret="", password_cost=16384, base_url="https://app.example.com", app_name="Acme")` |
| `{ server }` (not listening) | an object with `make_server(host="127.0.0.1", port=0)` returning a `ThreadingHTTPServer` that is not serving yet |
| `mailer.send({ to, subject, text })` | `mailer.send(to, subject, text)` |
| `now()` (milliseconds) | `now()` returns an `int` of milliseconds; the default is the wall clock |
| `HttpError` | `HttpError(status, code, message=None, headers=None)`, provided |

- `db` is an empty `sqlite3.Connection` opened with `check_same_thread=False`. Create your schema on it. The server handles requests on several threads, so guard `db` with one `threading.Lock`, or run each request's statements inside `with lock:`.
- `password_cost` is scrypt's `N`. `hashlib.scrypt` needs `maxmem` above its default for large `N`: pass `maxmem=128 * N * r * 2` or more.
- Use `hmac.compare_digest` for every secret comparison. Use `secrets.token_bytes` and `base64.urlsafe_b64encode(...).rstrip(b"=")` for tokens.
- Mailer exceptions must not fail the request.
- The tests scan a dump of every table for raw secrets, so store only SHA-256 hashes of tokens, refresh tokens and API keys.

## Notes

- Read `Content-Length` and reject a body over `MAX_BODY` with `413` before reading it. Close the connection after an error response if unread body bytes remain.
- Send `HTTP/1.1` responses with an explicit `Content-Length` and `Cache-Control: no-store` on token responses.
- `http.server` returns its own HTML error pages for malformed request lines. Override `send_error` or handle `do_*` for all methods so that unknown routes and methods produce the JSON error format.
- Tests use small `password_cost` values and an injected clock, so nothing waits in real time.
