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

Edit `exercise.go`. `DefaultMaxFrameSize` (1 MiB = 1048576), `ErrFrameTooLarge` and `ErrTruncated` are provided. Every `max` argument below means: zero or negative selects `DefaultMaxFrameSize`.

### `EncodeFrame(payload []byte, max int) ([]byte, error)`

- Returns a new slice: the 4-byte big-endian length, then a copy of the payload.
- A payload of exactly `max` bytes is allowed. One byte more returns an error for which `errors.Is(err, ErrFrameTooLarge)` is true.

### `NewDecoder(max int) *Decoder`

- `Push(chunk []byte) ([][]byte, error)` returns the payloads completed by this chunk, in order, or an empty result when none is complete. Each returned payload is its own copy: it shares memory neither with `chunk` nor with other frames.
- It handles any split: one byte at a time, several frames per chunk, chunks ending inside a header.
- As soon as a full 4-byte header announces a length greater than `max`, `Push` returns the frames completed before that header, together with an error wrapping `ErrFrameTooLarge`. A header announcing exactly `max` is fine. It must not wait for the payload.
- After that error the decoder stays failed: every later `Push` and `Close` returns the error.
- `Pending() int` is the number of buffered bytes that do not yet form a complete frame, header bytes included. It is `0` on a frame boundary.
- `Close() error` signals end of stream. It returns `nil` on a frame boundary and an error wrapping `ErrTruncated` when `Pending() > 0`.

### `StartEchoServer(addr string, max int) (*EchoServer, error)`

Listens on `addr` (for example `"127.0.0.1:0"`) and serves in goroutines. `Addr()` returns the actual `host:port`.

- For every connection, decode frames with your decoder and write each frame back, encoded, in order.
- Many connections can be served at once.
- If a connection announces an oversized frame, echo the frames completed before it, then close that connection. The server keeps serving others.
- When the client closes its side, close the connection.
- `Close() error` stops listening, closes open connections, and waits for every goroutine the server started. The tests run with `-race`.

### `SendFrames(addr string, payloads [][]byte, max int, timeout time.Duration) ([][]byte, error)`

Dials `addr`, sends all payloads as frames, and returns the echoed payloads once `len(payloads)` replies have arrived. The connection is closed on every path. `timeout` bounds the dial and the whole exchange.

- An oversized payload returns an error wrapping `ErrFrameTooLarge` before any connection is made.
- An empty `payloads` returns an empty result and no error.
- If the connection closes before all replies arrive, return an error.

## Run

```bash
npm run go -- check 14.01
```

Background: [JavaScript version](../../../node/14-networking/01-length-prefixed-framing/README.md), [Python version](../../../python/14-networking/01-length-prefixed-framing/README.md), [Networking handbook part](../../../../curriculum/networking/README.md).
