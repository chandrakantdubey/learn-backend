# Email: MIME builder and SMTP client in Go

Specification: [../README.md](../README.md). Edit the files in `starter/`.

```bash
npm run project -- smtp-mail --lang go              # your code
npm run project -- smtp-mail --lang go --reference  # the reference solution
```

The package is `smtpmail`. The tests run with `-race`.

## API

Do not use `net/smtp`, `mime/multipart`, `mime/quotedprintable` or `net/mail`: writing the message and the SMTP dialogue is the exercise. `net`, `bufio`, `encoding/base64`, `crypto/rand`, `regexp`, `strings` and `time` are enough.

| Specification (JavaScript) | Go |
|---|---|
| `MailError(category, message, code)` | `*MailError{Category, Message, Code}`; `Code` is 0 when there is none; `Retryable()` method; test with `errors.As` |
| category strings | `type Category string` with constants `Temporary`, `Permanent`, `Network`, `Protocol`, `Invalid` |
| `{ name, address }` or a string | `Address{Name, Address}`; an empty `Name` means a bare address |
| attachment `{ filename, content, contentType }` | `Attachment{Filename string, Content []byte, ContentType string}`; an empty `ContentType` means `application/octet-stream` |
| `auth: { user, pass }` | `*Auth{User, Pass}`; nil means no authentication |
| `{ address, code, message }` | `Rejection{Address, Code, Message}` |
| `encodeHeader(value)` | `EncodeHeader(value string) (string, error)` |
| `formatAddress(x)` | `FormatAddress(a Address) (string, error)` |
| `buildMessage({...})` | `BuildMessage(o BuildOptions) (string, error)` |
| `dotStuff(message)` | `DotStuff(message string) string` |
| `sendMail({...})` | `SendMail(o SendOptions) (SendResult, error)` |
| `createMailQueue({...})` | `NewMailQueue(o QueueOptions) *MailQueue` with `Deliver(Job) DeliveryResult` and `Stats() Stats` |

`BuildOptions` has `From Address`, `To`, `Cc []Address`, `Subject string`, `Text`, `HTML *string`, `Attachments []Attachment`, `Date time.Time` and `MessageID string`. `SendOptions` has `Host`, `Port`, `From`, `To`, `Message`, `Auth`, `HeloName` and `Timeout time.Duration`. `QueueOptions` has `Send func(Job) (SendResult, error)`, `MaxAttempts`, `Backoff func(attempt int) time.Duration` and `Sleep func(time.Duration)`.

Provided in the starter: all types, `MailError` with `Retryable`, `invalid` and `mailErr` helpers, `Ptr`, `FormatDate` (the RFC 5322 date) and `NewMailQueue` with its defaults.

## Notes

- **Optional values.** `Text` and `HTML` are `*string` so that an empty body (`Ptr("")`) differs from no body. A zero `Date` means `time.Now()`, an empty `MessageID` means "generate one", a zero `Timeout` means 5 seconds and an empty `HeloName` means `localhost`.
- **Not applicable in Go.** The JavaScript tests pass values of the wrong type (a number as an address, a string as `to`, a missing subject). Go's types rule that out, so those cases are not tested. An empty `Subject` is allowed.
- **Errors.** Every error is a `*MailError`. Return it as `error` and let callers use `errors.As`. Turn `net.Error` timeouts, `io.EOF`, refused connections and write errors into `Network` errors. `Error()` returns only `Message`.
- **Reading replies.** Wrap the connection in a `bufio.Reader` and call `conn.SetReadDeadline` before each reply, so the timeout applies to one reply at a time. Read lines with `ReadString('\n')`, accept CRLF or bare LF, and stop at the first line with `NNN ` (code, space).
- **Closing.** `SendMail` always attempts `QUIT` and closes the connection. After writing `QUIT`, half-close with `(*net.TCPConn).CloseWrite` and drain for a short time before `Close`. Closing a socket that has unread data sends a reset, which can make the server drop the `QUIT`.
- **Sizes.** The `SIZE` check uses `len(message)` in bytes.
- **Queue.** `Deliver` never returns an error. A `*MailError` with `Retryable()` true is retried after `Sleep(Backoff(attempt))`. Any other error, including one that is not a `*MailError`, is a final failure for the remaining recipients. `Delivered` and `Failed` are never nil. The default backoff is `time.Second << (attempt-1)`.
- **Concurrency.** The counters are behind a mutex, so one queue can be used from several goroutines.
- **Tests.** `test/fake_smtp_test.go` is a scripted fake SMTP server (one goroutine per connection). The tests close it in `t.Cleanup` and poll with a deadline instead of sleeping.
