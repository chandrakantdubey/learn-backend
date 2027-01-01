# Binary framing over TCP

TCP is a byte stream, not a message stream. Two `write()` calls on one side can arrive as one chunk, and one `write()` can arrive as several. Every protocol on top of TCP (HTTP, Redis, Postgres, WebSocket) defines *framing*: how to find where one message ends.

## Concepts

- Length-prefix framing: a fixed-size header says how many payload bytes follow.
- A `Buffer` is a fixed-size byte array. `buf.writeUInt32BE(n, offset)` and `buf.readUInt32BE(offset)` write and read 4-byte big-endian ("network order") integers.
- A decoder must keep leftover bytes between `push` calls and emit only complete frames.
- Never trust the length. A peer that announces a 4 GB frame must be rejected before you buffer it.

```text
+--------+---------------------+
| length | payload (length B)  |
| 4B BE  |                     |
+--------+---------------------+
```

## Your task

- `encodeFrame(payload)` takes a string or Buffer and returns a Buffer: 4-byte big-endian length followed by the payload bytes.
- `class FrameDecoder` with constructor option `{ maxFrameBytes = 1048576 }`:
  - `push(chunk)` accepts a Buffer and returns an array of complete payload Buffers decoded so far (possibly empty).
  - Incomplete frames are buffered until more bytes arrive. Chunks may split a header or a payload anywhere, and may hold several frames.
  - If a header announces a length greater than `maxFrameBytes`, throw an error with `code === 'EFRAMETOOBIG'` immediately, before the payload arrives.
  - `pending` getter returns how many bytes are buffered but not yet emitted.

## Run

```bash
npm run check -- 03.05
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md).
