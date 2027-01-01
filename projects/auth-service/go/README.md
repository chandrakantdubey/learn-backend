# SaaS auth service in Go

Specification: [../README.md](../README.md). Edit the files in `starter/`.

```bash
npm run project -- auth-service --lang go              # your code
npm run project -- auth-service --lang go --reference  # the reference solution
```

The package is `authservice`. The tests run with `-race`.

## API

Standard library only. The Go standard library has no scrypt and no SQL engine, so this port differs from the specification in two places:

- Passwords are hashed with PBKDF2-HMAC-SHA256. `PasswordCost` is the iteration count (default 600000; tests use 1024). Implement PBKDF2 yourself from `crypto/hmac` (`crypto/pbkdf2` only exists from Go 1.24).
- State lives in memory, guarded by a `sync.Mutex`. There is no `db` argument.

| Specification (JavaScript) | Go |
|---|---|
| `base32Encode(buffer)` | `Base32Encode(data []byte) string`, no padding |
| `base32Decode(text)` | `Base32Decode(text string) ([]byte, error)`; ignores padding, whitespace and case; error on any other character |
| `hotp(secret, counter, digits)` | `HOTP(secret []byte, counter uint64, digits int) string`; `digits <= 0` means 6 |
| `totp(secret, timeMs, { step, digits })` | `TOTP(secret []byte, t time.Time, step, digits int) string`; `step <= 0` means 30 |
| `createApp({...})` | `NewApp(Options{Mailer, Now, Secret, PasswordCost, BaseURL, AppName}) *App`; zero values select the defaults |
| `{ server }` | `(*App).Handler() http.Handler`; the tests wrap it in `httptest.NewServer` |
| `mailer.send({ to, subject, text })` | `Mailer` interface: `Send(to, subject, text string) error`; the service ignores the error |
| `now()` (milliseconds) | `Options.Now func() time.Time`; default `time.Now` |
| database dump used by the secrets-at-rest test | `(*App).Dump() string`: every stored value as text |
| `HttpError` | unexported `apiError`, built with `errf(status, code, message)`; provided |

Constants `AccessTTLSeconds`, `RefreshTTLMs`, `VerifyTTLMs`, `ResetTTLMs`, `LockAfter`, `LockMs` and `MaxBody` are provided.

## Notes

- Handlers run concurrently. Take the mutex for each state change, and do PBKDF2 outside it.
- Use `crypto/subtle.ConstantTimeCompare` or `hmac.Equal` for secrets, and `crypto/rand` for tokens. Encode tokens with `base64.RawURLEncoding`.
- Wrap the request body with `http.MaxBytesReader` (or check `Content-Length`) and answer `413` above `MaxBody`.
- `Dump` must include everything you keep, including hashes of tokens but never raw tokens, or the secrets-at-rest test will find them.
- The mux's default `404` and `405` responses are plain text. Route by hand or wrap the mux so that every error uses the JSON error format.
