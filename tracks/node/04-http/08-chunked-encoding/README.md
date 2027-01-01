# Chunked encoding and message framing

A server that reads HTTP bodies must decide, from the headers alone, where each message ends. Get it slightly different from the proxy in front of it and an attacker can hide a second request inside the first one. This lesson builds the body decoder of an HTTP/1.1 parser: `Content-Length` bodies, chunked transfer coding with trailers, and the strict rejections that keep framing unambiguous.

## Concepts

- **Framing** is how a receiver knows where one HTTP message body ends and the next message starts. On a reused connection, two parties that disagree about framing disagree about where the next request begins. That disagreement is request smuggling.
- RFC 9112 section 6 gives the rules. `Transfer-Encoding` wins over `Content-Length`, and a message with both is the classic smuggling vector: a front end honors one, the back end honors the other. A strict decoder rejects the message instead of choosing.
- **Content-Length** is a non-negative decimal integer. Several `Content-Length` values (repeated headers or a comma list such as `5, 5`) are only acceptable if they are all identical. Signs, spaces inside the number, hex and empty values are invalid.
- **Chunked transfer coding** sends the body as a sequence of chunks: the size in hexadecimal, optional `;extension` text, CRLF, exactly that many data bytes, CRLF. A chunk of size 0 ends the body. It is followed by optional trailer fields and a final empty line.

```text
5\r\n
hello\r\n
6;note=x\r\n
 world\r\n
0\r\n
Expires: never\r\n
\r\n
```

- The decoder is **incremental**: TCP delivers bytes in arbitrary pieces, so a chunk size line, a CRLF or the data can be split anywhere. The result must not depend on how the input was split.
- Everything the peer controls must be bounded: body size, the length of any line, and the total size of the trailers. Check a declared size before reading the data, not after.
- When the body ends in the middle of a write, the bytes after it belong to the next message. Return them untouched so the caller can parse the next request. A decoder that swallows or over-reads them is a smuggling bug too.

## Your task

`FramingError` (with a `code` field) is provided.

Implement `createBodyDecoder(headers, { maxBodySize = 1048576, maxLineLength = 1024, maxTrailerBytes = 8192 } = {})`.

- `headers` is an array of `[name, value]` string pairs, in wire order, for the message being decoded. Repeated names are allowed.
- It returns a decoder, or throws `FramingError` for the header rules below.
- `decoder.write(chunk)` takes a `Buffer` or `Uint8Array` and returns `{ data, done, rest }`: `data` is a `Buffer` with the body bytes found in this call (chunk framing removed), `done` says the body is complete, and `rest` is a `Buffer` with the input bytes after the end of the body (empty unless `done`). `write` throws `FramingError` on a framing violation. An empty `chunk` is allowed.
- `decoder.done` is a boolean, `decoder.trailers` is an array of `[name, value]` (empty until the trailers have been read).
- `decoder.end()` is described below.

`FramingError` has `name === 'FramingError'` and a string `code`.

### Choosing the framing

Header names are case-insensitive. Apply these rules in order when the decoder is created, and fail with the listed `code`:

| Condition | `code` |
|---|---|
| a `Transfer-Encoding` header and a `Content-Length` header are both present (checked first, even if the `Content-Length` value is invalid) | `conflicting_framing` |
| `Transfer-Encoding` values (repeated headers are joined with `,`, then split on `,` and trimmed) are anything other than exactly one coding equal to `chunked`, case-insensitive. `gzip`, `gzip, chunked`, `chunked, chunked` and an empty value are all rejected | `unsupported_transfer_encoding` |
| a `Content-Length` value (after splitting comma lists and trimming spaces and tabs) is not one or more ASCII digits, or does not fit in a safe integer | `invalid_content_length` |
| the `Content-Length` values are not all textually identical (`5` and `05` differ) | `conflicting_content_length` |
| `Content-Length` is greater than `maxBodySize` | `body_too_large` |

A valid `Content-Length: n` means exactly `n` body bytes (leading zeros are fine). With neither header the body is empty and the decoder is already done. With `Content-Length: 0` it is also already done.

### Decoding chunked bodies

Feed bytes in with `write`. Each call consumes as much input as it can and reports what it found. Fail with these codes:

| Condition | `code` |
|---|---|
| a chunk size line is not `hexdigits`, optionally followed by spaces or tabs and `;` and anything; the line must end with CRLF, with no other CR or LF inside. Empty, `g`, `-1`, `+5`, `0x5`, a leading space, trailing spaces without `;`, a bare LF line ending, or more than 15 hex digits are all invalid. Hex digits are case-insensitive and leading zeros are fine | `invalid_chunk_size` |
| the two bytes after a chunk's data are not CRLF (this also catches data longer than the declared size) | `missing_chunk_crlf` |
| a line (chunk size line or trailer line, counted without the LF) grows beyond `maxLineLength` bytes before its LF arrives | `line_too_long` |
| the running total of decoded bytes plus a newly announced chunk size would exceed `maxBodySize`. Fail as soon as the size line is complete, before any of that chunk's data | `body_too_large` |
| a trailer line does not match `token: value` (a line that starts with a space or tab, a missing colon, a name that is not an HTTP token, a bare LF ending), or the name is `Content-Length` or `Transfer-Encoding` in any case | `invalid_trailer` |
| all trailer bytes (every trailer line plus the final empty line, including CRLFs) exceed `maxTrailerBytes` | `trailers_too_large` |

Chunk extensions are ignored. Trailers are collected as `[lowercase name, value]` with surrounding spaces and tabs trimmed from the value. The body is done when the final empty line after the trailers has been read.

### After an error and after the end

- Once any method has thrown, the decoder is failed: every later `write` throws the same error again.
- Once the body is complete, `write` returns no data, `done` true and the whole input as `rest`.
- `end()` is called when the connection closes. It throws `incomplete_body` if the body is not complete (a short `Content-Length` body, a chunked body without its last chunk) and does nothing otherwise.

## Run

```bash
npm run node -- check 04.08
```

Background: [Python version](../../../python/04-http/08-chunked-encoding/README.md), [Go version](../../../go/04-http/08-chunked-encoding/README.md), [HTTP handbook part](../../../../curriculum/http/README.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md). Specification: RFC 9112 sections 6 and 7.1.

