# Email: MIME builder and SMTP client in Python

Specification: [../README.md](../README.md). Edit `starter/smtp_mail.py`.

```bash
npm run project -- smtp-mail --lang python              # your code
npm run project -- smtp-mail --lang python --reference  # the reference solution
```

## API

Standard library only. Do not use `smtplib` or `email.message`: the point is to write the MIME text and the SMTP dialogue yourself. `socket`, `base64`, `secrets`, `urllib.parse.quote` and `datetime` are enough.

| Specification (JavaScript) | Python |
|---|---|
| `MailError(category, message, code)` | `MailError(category, message, code=None)`, an `Exception` with `.category`, `.message`, `.code` and a `retryable` property |
| category strings | constants `TEMPORARY`, `PERMANENT`, `NETWORK`, `PROTOCOL`, `INVALID` (equal to `"temporary"` and so on) |
| `{ name, address }` | dataclass `Address(address, name="")` |
| attachment `{ filename, content, contentType }` | `Attachment(filename, content, content_type="application/octet-stream")`; `content` is `bytes` or `str` |
| `auth: { user, pass }` | `Auth(user, password)` |
| `{ address, code, message }` (rejected or failed) | `Rejection(address, code, message)` |
| `sendMail` result | `SendResult(accepted, rejected, response)` |
| queue job `{ from, to, message }` | `Job(from_addr, to, message)` |
| `deliver` result | `DeliveryResult(status, attempts, delivered, failed)` |
| `encodeHeader(value)` | `encode_header(value) -> str` |
| `formatAddress(x)` | `format_address(x) -> str`; `x` is a `str` or an `Address` |
| `buildMessage({...})` | `build_message(*, from_addr, to, subject, text=None, html=None, cc=None, attachments=None, date=None, message_id=None) -> str`; `date` is a `datetime` (naive means UTC, default now) |
| `dotStuff(message)` | `dot_stuff(message) -> str` |
| `sendMail({...})` | `send_mail(*, host, port, from_addr, to, message, auth=None, helo_name="localhost", timeout=5.0) -> SendResult` |
| `createMailQueue({...})` | `MailQueue(send, max_attempts=5, backoff=..., sleep=time.sleep)` with `deliver(job)` and `stats()` |

Provided in the starter: the constants, `MailError`, all dataclasses, `format_date` (the RFC 5322 date) and the `MailQueue` constructor.

## Notes

- **Blocking I/O.** `send_mail` and `MailQueue.deliver` are plain blocking functions. Use `socket.create_connection` and `sock.settimeout`. A timeout, a reset, a refused connection and an unexpected close are all `NETWORK` errors. Convert `OSError` and `socket.timeout` into `MailError`.
- **Timeouts are seconds.** `timeout` is a float number of seconds for each awaited reply. `backoff(attempt)` returns seconds (default `1.0 * 2 ** (attempt - 1)`), and `sleep(seconds)` receives that value. Tests pass a fake `sleep` that records the values.
- **Queue errors.** `send` may raise `MailError`. A `MailError` with `retryable` true is retried. Any other exception (for example a `TypeError`) is a final failure and is not retried. `deliver` never raises for delivery problems.
- **Queue rejections.** A `Rejection` with a `code` from 400 to 499 is retried. Any other code is final. For a whole-call error, every undelivered recipient gets a `Rejection` with the error's `code` and message.
- **Stats.** `stats()` returns a new dict `{"sent": n, "partial": n, "failed": n}`.
- **Bytes and text.** The message is a `str`. Encode it as UTF-8 when you write it to the socket, and use the encoded length for the `SIZE` check. Attachment `content` of type `str` is encoded as UTF-8 before base64.
- **Invalid input.** Anything that is not a valid address (including a value that is not a `str`) raises `MailError(INVALID, ...)`. In `build_message`, a missing subject (`None`), an empty `to`, or neither `text` nor `html` is also `INVALID`. `text=""` is valid and produces an empty body.
- **Boundary.** Generate it with `secrets.token_hex`. Base64 output never contains `=_`, so a boundary that starts with `=_b_` cannot appear inside an encoded part.
- **Test server.** The tests include a threaded fake SMTP server (`FakeSmtp` in `test/test_acceptance.py`). It records every command and message, so you can read it to see what a client is expected to send.
