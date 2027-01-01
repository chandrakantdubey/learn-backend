# Length-prefixed framing over TCP

TCP delivers a stream of bytes, not messages. One `write` of 100 bytes can arrive as a single 100-byte read, as two reads of 50, as 100 reads of one byte, or glued to the next message. Any protocol that sends discrete messages over TCP must therefore mark where each message ends. The simplest way is to put the message length in front of it.

This lesson builds that layer: an encoder, an incremental decoder that copes with arbitrary chunk boundaries, and a small echo server and client that use it over a real local TCP connection.

## Concepts

- **Frame layout.** A frame is a 4-byte unsigned length in big-endian (network) byte order, followed by exactly that many payload bytes. The length counts the payload only, not the header. A zero length is a valid, empty frame.

```text
 0        4                4+N
 +--------+----------------+
 | length | payload (N)    |
 +--------+----------------+
   uint32     N bytes
   big-endian
```

- **Reads do not line up with writes.** A decoder must accept any split of the stream: in the middle of a header, in the middle of a payload, several frames in one chunk, or a chunk that ends exactly on a boundary.
- **Limit before you buffer.** The length comes from the peer. If you trust it, a 4-byte header `ff ff ff ff` makes you wait for (and store) 4 GiB. Reject the frame as soon as the 4 header bytes are known to exceed your maximum, before any payload arrives.
- **A framing error is not recoverable.** After an oversized or corrupt header you cannot know where the next frame starts, so the decoder stays failed and the server drops the connection.
- **End of stream inside a frame is an error.** A clean close happens on a frame boundary. Bytes left over mean the peer was cut off.

## Your task

Edit `exercise.mjs`. The constant `DEFAULT_MAX_FRAME_SIZE` (1 MiB = 1048576) and the error classes are provided.

### `encodeFrame(payload, { maxFrameSize = DEFAULT_MAX_FRAME_SIZE } = {})`

- `payload` is a `Buffer` or `Uint8Array`; anything else throws `TypeError`.
- Returns a new `Buffer`: the 4-byte big-endian length, then the payload.
- A payload of exactly `maxFrameSize` bytes is allowed. One byte more throws `FrameTooLargeError` (`code === 'FRAME_TOO_LARGE'`).

### `createFrameDecoder({ maxFrameSize = DEFAULT_MAX_FRAME_SIZE } = {})`

Returns `{ push(chunk), end(), pending }`.

- `push(chunk)` takes a `Buffer` and returns an array of the payloads (as `Buffer`s) completed by this chunk, in order. It returns `[]` when no frame is complete yet. Returned payloads must not share memory with the input chunk, so the caller may reuse its buffer.
- It handles any split: one byte at a time, several frames per chunk, chunks ending inside a header.
- As soon as a full 4-byte header announces a length greater than `maxFrameSize`, `push` throws `FrameTooLargeError`. A header announcing exactly `maxFrameSize` is fine. It must not wait for the payload. Frames that were completed earlier in the same chunk are attached to the error as `error.frames`.
- After that error the decoder stays failed: every later `push` and `end` throws the same error.
- `pending` is the number of bytes buffered that do not yet form a complete frame (header bytes included). It is `0` on a frame boundary.
- `end()` signals end of stream. It returns normally on a frame boundary and throws `TruncatedFrameError` (`code === 'FRAME_TRUNCATED'`) when `pending > 0`.

### `startEchoServer({ host = '127.0.0.1', port = 0, maxFrameSize } = {})`

Returns a promise for `{ port, close() }`. The server listens on a real TCP port (`0` lets the OS choose; `port` is the actual one).

- For every connection, decode frames with your decoder and write each frame back, encoded, in order.
- Many connections can be served at once.
- If a connection announces an oversized frame, echo the frames that were completed before it, then destroy that connection. The server keeps serving others.
- When the client closes its side, end the connection.
- `close()` returns a promise. It stops listening, destroys open connections, and resolves when the server is closed.

### `sendFrames({ host = '127.0.0.1', port, maxFrameSize }, payloads)`

Opens a connection, sends all `payloads` as frames, and resolves with the array of echoed payloads once `payloads.length` replies have arrived. The socket is closed in every outcome.

- An oversized payload rejects with `FrameTooLargeError` before any connection is opened.
- `payloads = []` resolves to `[]`.
- If the connection closes before all replies arrive, reject with an `Error`. Socket errors reject too.

## Run

```bash
npm run node -- check 14.01
```

Background: [Python version](../../../python/14-networking/01-length-prefixed-framing/README.md), [Go version](../../../go/14-networking/01-length-prefixed-framing/README.md), [Networking handbook part](../../../../curriculum/networking/README.md).
