# Streaming line splitter

Sockets and files deliver bytes in arbitrary chunks. A chunk can end in the middle of a line, or even in the middle of a multi-byte UTF-8 character. A line splitter buffers the tail and emits only complete lines. Logs, SMTP, Redis inline commands and NDJSON all rely on this.

## Your task

`LineSplitter(max_length=65536)`:

- `feed(chunk)` takes `bytes` and returns a list of **complete lines as `str`**, without the line ending. Lines end with `\n`; a `\r` immediately before it is removed too. Decode each complete line as UTF-8 with `errors="replace"`. Decode only whole lines so a character split across chunks is never damaged.
- Empty lines are returned as `""`.
- If the unfinished line (the buffer with no newline yet) would exceed `max_length` bytes, raise `LineTooLong`. This stops a client from growing your buffer forever without sending a newline.
- `flush()` returns the buffered partial line as `str` (or `None` if the buffer is empty) and clears the buffer. Call it when the stream ends.

## Run

```bash
npm run py -- check 03.03
```

Background: [JavaScript version](../../../node/03-node/03-streams/README.md), [Node.js runtime guide](../../../../guides/node-runtime-guide.md).
