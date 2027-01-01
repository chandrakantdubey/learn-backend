# Email: MIME builder and a raw SMTP client

Send email without a mail library. You build a standards-compliant message (headers, UTF-8 subjects, HTML and plain text alternatives, attachments) and deliver it by speaking SMTP over a TCP socket: the same conversation every mail transfer agent has on port 25 or 587. Then you wrap it in a retry queue that distinguishes temporary from permanent failures.

## Background: the SMTP conversation

SMTP is a line-based text protocol. The client sends a command, the server answers with a three-digit code.

```text
S: 220 mail.example.com ESMTP ready
C: EHLO client.example.org
S: 250-mail.example.com
S: 250-SIZE 10485760
S: 250-AUTH PLAIN LOGIN
S: 250 8BITMIME
C: AUTH PLAIN AGFsaWNlAHNlY3JldA==         base64("\0alice\0secret")
S: 235 2.7.0 Authentication successful
C: MAIL FROM:<alice@example.org>
S: 250 OK
C: RCPT TO:<bob@example.com>
S: 250 OK
C: RCPT TO:<ghost@example.com>
S: 550 5.1.1 No such user
C: DATA
S: 354 End data with <CR><LF>.<CR><LF>
C: From: ...        (the message, ending with a line containing only ".")
C: .
S: 250 OK queued as 12345
C: QUIT
S: 221 Bye
```

- **Reply codes.** `2xx` success, `3xx` the server wants more (`354` = send the message), `4xx` **temporary** failure (try again later), `5xx` **permanent** failure (do not retry). Only the first digit decides whether a retry makes sense.
- **Multi-line replies.** `250-text` means "more lines follow", `250 text` (space) is the last line. A reply may arrive split across TCP chunks, and a chunk may carry several lines.
- **Dot-stuffing.** The message ends with `<CRLF>.<CRLF>`. A message line that itself starts with `.` would end the message early, so the sender doubles it (`.hidden` becomes `..hidden`) and the receiver removes one dot.
- **Line endings** on the wire are always CRLF.
- **Envelope vs headers.** `MAIL FROM` and `RCPT TO` are the envelope (where the message really goes, and where bounces return). The `To:` and `From:` headers are only what the recipient's mail program shows. Bcc recipients appear only in the envelope.

*Figure: an SMTP session is a strict dialogue of commands and numbered replies. The message itself is sent after DATA and ends with a line containing only a dot.*

```mermaid
sequenceDiagram
    participant C as Client
    participant S as SMTP server
    S-->>C: 220 mail.example.test ready
    C->>S: EHLO client.example
    S-->>C: 250-mail.example.test, 250 8BITMIME
    C->>S: MAIL FROM:<app@example.com>
    S-->>C: 250 OK
    C->>S: RCPT TO:<ann@example.net>
    S-->>C: 250 OK
    C->>S: DATA
    S-->>C: 354 end with a dot
    C->>S: headers, blank line, body, then a line with "."
    S-->>C: 250 queued
    C->>S: QUIT
    S-->>C: 221 bye
```

### Message format (RFC 5322 + MIME)

```text
From: "Alice" <alice@example.org>
To: bob@example.com
Subject: =?UTF-8?B?w4BuIGVtYWls?=
Date: Tue, 14 Nov 2023 22:13:20 +0000
Message-ID: <abc123@example.org>
MIME-Version: 1.0
Content-Type: multipart/alternative; boundary="b1"

--b1
Content-Type: text/plain; charset=utf-8
Content-Transfer-Encoding: base64

SGVsbG8gQm9i...
--b1
Content-Type: text/html; charset=utf-8
Content-Transfer-Encoding: base64

PHA+SGVsbG8...
--b1--
```

- Header values must be ASCII. Non-ASCII text (subjects, display names) uses **RFC 2047 encoded words**: `=?UTF-8?B?<base64>?=`, each at most 75 characters; split long text between characters, never inside a UTF-8 sequence, and separate words with folding whitespace.
- A header value with a CR or LF is a **header injection** vulnerability: `Subject: hi\r\nBcc: attacker@evil.com` adds a recipient. Reject it.
- Body parts here use `Content-Transfer-Encoding: base64` wrapped at 76 characters per line.
- Text plus HTML is `multipart/alternative` (plain first, HTML last: the client shows the last one it understands). Attachments wrap everything in `multipart/mixed`.

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- smtp-mail`).

1. `MailError` (provided): `category` is `'temporary' | 'permanent' | 'network' | 'protocol' | 'invalid'`, plus `code` (SMTP code or `undefined`) and a `retryable` getter that is true for `temporary` and `network`.
2. `encodeHeader(value)`: ASCII text unchanged; otherwise RFC 2047 words joined with `\r\n ` (CRLF + space) so each word is at most 75 characters. Throw `MailError('invalid')` if the value has a CR or LF.
3. `formatAddress(addressOrObject)`: `'a@b.c'` or `{ name, address }`. Validate the address (no whitespace, angle brackets, quotes, commas, CR/LF; exactly one `@`; non-empty parts) or throw `MailError('invalid')`. A plain-ASCII name made of letters, digits and spaces is written as-is, other ASCII names as a quoted string (escape `"` and `\`), non-ASCII names as an encoded word. Result: `Name <address>` or just the address.
4. `buildMessage({ from, to, cc, subject, text, html, attachments, date, messageId })` returns the message string with CRLF line endings:
   - Headers in this order: `From`, `To`, `Cc` (if any), `Subject`, `Date` (`Tue, 14 Nov 2023 22:13:20 +0000` format, UTC), `Message-ID`, `MIME-Version: 1.0`, then the content headers. `to` is a non-empty array, joined with `,\r\n ` (folded). `Message-ID` is the `messageId` option (must look like `<...@...>`) or a generated one using the sender's domain. At least one of `text`, `html` is required.
   - Structure as described above; attachments are `{ filename, content, contentType = 'application/octet-stream' }` with `Content-Disposition: attachment; filename="..."`. Filenames containing CR, LF, `"` or `/` or `\` are rejected; non-ASCII filenames add `filename*=UTF-8''<percent-encoded>` after an ASCII fallback `filename="..."` (non-ASCII characters replaced by `_`).
   - The boundary must not occur inside any part.
5. `dotStuff(message)`: normalizes bare `\n` and `\r` to CRLF, doubles a leading `.` on every line, and makes sure the result ends with CRLF.
6. `sendMail({ host, port, from, to, message, auth, heloName = 'localhost', timeoutMs = 5000 })` delivers a message over SMTP. `from` and `to` are bare envelope addresses. Returns `{ accepted: [addr], rejected: [{ address, code, message }], response }` (`response` is the final reply to the end of DATA). Behavior:
   - Validate addresses first; invalid ones throw `MailError('invalid')` **before connecting**.
   - Expect `220` greeting (a `4xx`/`5xx` greeting is a temporary/permanent error). Send `EHLO`; if it gets a `5xx`, fall back to `HELO`. Parse extension lines (`SIZE n`, `AUTH ...`).
   - With `auth: { user, pass }`: require `AUTH PLAIN` in the extensions (otherwise permanent error), send `AUTH PLAIN <base64>`, expect `235`; any other reply is an error with the category from the code (535 is permanent).
   - If `SIZE` was advertised and the message is larger, throw a permanent error without sending `MAIL FROM`.
   - `MAIL FROM:<from>`, then `RCPT TO:<addr>` for each recipient. `250`/`251` accept; any other reply puts the address in `rejected`. If nobody was accepted, throw a `MailError` with the category and code of the first rejection. A failing `MAIL FROM` is an error by its code class.
   - `DATA` must get `354`, then send `dotStuff(message)` followed by `.\r\n`, expect `250`.
   - Always send `QUIT` and close the socket at the end, success or failure.
   - Socket errors, an unexpected close and timeouts (no reply within `timeoutMs`) are `network` errors. Garbage that is not a reply is a `protocol` error.
7. `createMailQueue({ send, maxAttempts = 5, backoffMs = (attempt) => 1000 * 2 ** (attempt - 1), sleep })` returns `{ deliver(job), stats() }`. `deliver({ from, to, message })` calls `send` and retries: a retryable error (or recipients rejected with a `4xx` code) is retried after `await sleep(backoffMs(attempt))`, only for the still-undelivered recipients, up to `maxAttempts` attempts. A permanent error or permanently rejected recipients (`5xx`) are final. It resolves `{ status, attempts, delivered: [addr], failed: [{ address, code, message }] }` where `status` is `'sent'` (everyone delivered), `'partial'`, or `'failed'`. It never throws for delivery problems. `stats()` returns `{ sent, partial, failed }` counters.

*Figure: the retry queue distinguishes temporary failures (4xx, network errors), which are retried with backoff, from permanent ones (5xx), which fail at once.*

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Sending: attempt due
    Sending --> Sent: 250 after DATA
    Sending --> Pending: 4xx or network error, attempts left
    Sending --> Failed: 5xx, or attempts used
    Sent --> [*]
    Failed --> [*]
```

## Tips

- Read the socket into a buffer, split on `\r\n`, and feed lines to a reply assembler that returns when it sees `NNN ` (code, space). Keep partial lines for the next chunk.
- Write the conversation as `await command('MAIL FROM:<...>', [250])` helpers that send a line, wait for one reply and validate the code.
- Use one timer per awaited reply, cleared when it arrives.
- STARTTLS and implicit TLS (port 465) are out of scope for the tests; add `tls.connect` / `socket upgrade` as a stretch.

## Stretch goals

STARTTLS, `AUTH LOGIN`, DKIM signing (RSA-SHA256 over canonicalized headers), an inbound SMTP server that accepts mail and stores it, bounce (DSN) generation, connection reuse for many messages, MX lookup with your dns-server project.
