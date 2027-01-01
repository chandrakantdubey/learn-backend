# Streaming line splitter

Sockets and files deliver bytes in arbitrary chunks. A chunk can end in the middle of a line, or even in the middle of a multi-byte UTF-8 character. A line splitter buffers the tail and emits only complete lines. Logs, SMTP, Redis inline commands and NDJSON all rely on this.

## Your task

`NewLineSplitter(maxLength int) *LineSplitter` (`0` means 65536):

- `Feed(chunk []byte) ([]string, error)` returns the **complete lines**, without the line ending. Lines end with `\n`, and a `\r` just before it is removed too. Convert each line with `strings.ToValidUTF8(line, "\uFFFD")` so invalid bytes are replaced. Decode whole lines only, so a character split across chunks is never damaged.
- Empty lines are returned as `""`.
- If the unfinished line (the buffer without a newline) would exceed `maxLength` bytes, return `ErrLineTooLong`. This stops a client from growing your buffer forever without sending a newline.
- `Flush() (string, bool)` returns the buffered partial line (`false` if the buffer is empty) and clears it. Call it when the stream ends.

## Run

```bash
npm run go -- check 03.03
```

Background: [JavaScript version](../../../node/03-node/03-streams/README.md), [Node.js runtime guide](../../../../guides/node-runtime-guide.md).
