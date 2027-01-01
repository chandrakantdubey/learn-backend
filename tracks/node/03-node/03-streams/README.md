# Streams

`readFile` loads a whole file into memory. A 4 GB log file or an upload from a slow client cannot be handled that way. Streams process data in chunks, and backpressure keeps a fast producer from overrunning a slow consumer.

## Concepts

- A `Readable` yields chunks (`Buffer` or string). Chunk boundaries are arbitrary: a line, a UTF-8 character or a JSON token can be split across two chunks.
- Decode with `TextDecoder` using `{ stream: true }` or `setEncoding('utf8')`; calling `chunk.toString()` per chunk corrupts multi-byte characters that straddle a boundary.
- Readables are async iterable: `for await (const chunk of readable)`.
- `stream.pipeline(src, ...transforms, dest)` wires streams together, forwards errors and destroys every stream on failure. Do not use `.pipe()` in new code.
- A `Transform` receives chunks and pushes results. Backpressure is handled by the stream machinery when you use `pipeline` or `for await`.

```js
import { pipeline } from 'node:stream/promises';
await pipeline(createReadStream('in.log'), createGzip(), createWriteStream('in.log.gz'));
```

## Your task

- `lines(readable)` is an async generator yielding each line (without the `\n` or `\r\n`) from a stream of string or Buffer chunks. Handle lines split across chunks, multi-byte characters split across chunks, and a final line without a trailing newline. An empty trailing segment is not a line.
- `countBytes()` returns a `Transform` that passes data through unchanged and exposes `.bytes` (total bytes seen).
- `toUpperCase(readable)` returns a `Readable` (use `Readable.from` on an async generator) of the upper-cased text, preserving chunk-boundary correctness.
- `collect(readable, maxBytes)` reads the whole stream into a Buffer; if more than `maxBytes` arrive, destroy the stream and reject with an error whose `code` is `ETOOBIG`.

## Run

```bash
npm run check -- 03.03
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md).
