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

Edit `exercise.py`. `DEFAULT_MAX_FRAME_SIZE` (1 MiB = 1048576), `FrameTooLargeError` and `TruncatedFrameError` (both `ValueError` subclasses) are provided.

### `encode_frame(payload, max_frame_size=DEFAULT_MAX_FRAME_SIZE) -> bytes`

- `payload` is `bytes`, `bytearray` or `memoryview`; anything else (such as `str`) raises `TypeError`.
- Returns `bytes`: the 4-byte big-endian length, then the payload.
- A payload of exactly `max_frame_size` bytes is allowed. One byte more raises `FrameTooLargeError`.

### `FrameDecoder(max_frame_size=DEFAULT_MAX_FRAME_SIZE)`

- `feed(data) -> list[bytes]` takes bytes-like data and returns the payloads completed by it, in order, or `[]` when none is complete. Returned payloads are plain `bytes` and independent of the input object.
- It handles any split: one byte at a time, several frames per chunk, chunks ending inside a header.
- As soon as a full 4-byte header announces a length greater than `max_frame_size`, `feed` raises `FrameTooLargeError`. A header announcing exactly `max_frame_size` is fine. It must not wait for the payload. Frames completed earlier in the same call are available as `error.frames`.
- After that error the decoder stays failed: every later `feed` and `close` raises the same error.
- `pending` (property) is the number of buffered bytes that do not yet form a complete frame, header bytes included. It is `0` on a frame boundary.
- `close()` signals end of stream. It returns normally on a frame boundary and raises `TruncatedFrameError` when `pending > 0`.

### `start_echo_server(host="127.0.0.1", port=0, max_frame_size=DEFAULT_MAX_FRAME_SIZE) -> EchoServer`

Starts a TCP server in background threads and returns an `EchoServer` with attributes `host`, `port` (the actual port when `0` was requested) and a `close()` method. The skeleton of `EchoServer` is in the starter; you may add whatever fields and methods you need.

- For every connection, decode frames with your decoder and send each frame back, encoded, in order.
- Many connections can be served at once.
- If a connection announces an oversized frame, echo the frames completed before it, then close that connection. The server keeps serving others.
- When the client closes its side, close the connection.
- `close()` stops listening, closes open connections, and returns once the listener is shut down. The threads must be daemon threads so a failure never keeps the interpreter alive.

### `send_frames(address, payloads, max_frame_size=DEFAULT_MAX_FRAME_SIZE, timeout=5.0) -> list[bytes]`

`address` is `(host, port)`. Connects, sends all payloads as frames, and returns the echoed payloads once `len(payloads)` replies have arrived. The socket is closed in every outcome.

- An oversized payload raises `FrameTooLargeError` before any connection is made.
- An empty `payloads` list returns `[]`.
- If the connection closes before all replies arrive, raise `ConnectionError`.
- `timeout` applies to connecting and to each read.

## Run

```bash
npm run py -- check 14.01
```

Background: [JavaScript version](../../../node/14-networking/01-length-prefixed-framing/README.md), [Go version](../../../go/14-networking/01-length-prefixed-framing/README.md), [Networking handbook part](../../../../curriculum/networking/README.md).
