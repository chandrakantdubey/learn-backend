# WebSocket server from raw bytes

Implement RFC 6455 yourself: the HTTP upgrade handshake, frame encoding and decoding, masking, fragmentation, ping/pong and the close handshake. Then build a chat server on top. No `ws` package: only `node:http`, `node:net` and `node:crypto`.

## Background

A WebSocket starts as an HTTP request and then turns the TCP connection into a bidirectional message channel.

```http
GET /chat HTTP/1.1
Host: localhost
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==
Sec-WebSocket-Version: 13
```

```http
HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
```

`Sec-WebSocket-Accept` is `base64(sha1(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))`. The server proves it understood the upgrade; it is not a security mechanism.

*Figure: the opening handshake is an ordinary HTTP request that asks to upgrade. The server proves it understood by hashing the client's key with the fixed GUID, then both sides switch to WebSocket frames on the same TCP connection.*

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    C->>S: GET /chat HTTP/1.1, Upgrade: websocket, Connection: Upgrade, Sec-WebSocket-Key: K
    S->>S: accept = base64(SHA-1(K + 258EAFA5-E914-47DA-95CA-C5AB0DC85B11))
    S-->>C: 101 Switching Protocols, Sec-WebSocket-Accept: accept
    C->>S: masked text frame
    S-->>C: unmasked text frame
    C->>S: ping
    S-->>C: pong with the same payload
```

### Frame layout

```text
 0                   1                   2                   3
 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1
+-+-+-+-+-------+-+-------------+-------------------------------+
|F|R|R|R| opcode|M| Payload len |    Extended payload length    |
|I|S|S|S|  (4)  |A|     (7)     |             (16/64)           |
|N|V|V|V|       |S|             |   (if payload len==126/127)   |
| |1|2|3|       |K|             |                               |
+-+-+-+-+-------+-+-------------+ - - - - - - - - - - - - - - - +
|     Extended payload length continued, if payload len == 127  |
+ - - - - - - - - - - - - - - - +-------------------------------+
|                               |Masking-key, if MASK set to 1  |
+-------------------------------+-------------------------------+
| Masking-key (continued)       |          Payload Data         |
+-------------------------------- - - - - - - - - - - - - - - - +
```

- `opcode`: `0x0` continuation, `0x1` text, `0x2` binary, `0x8` close, `0x9` ping, `0xA` pong.
- Payload length: 0-125 in the 7 bits; `126` means the next 2 bytes (big-endian) hold it; `127` means the next 8 bytes do (the top bit must be 0).
- Client-to-server frames **must** be masked: `payload[i] ^= maskKey[i % 4]`. Server-to-client frames must not be.
- Control frames (`0x8-0xF`) must have payload ≤ 125 bytes and must not be fragmented.
- A message may be split into a first frame (text/binary, `FIN=0`), continuation frames, and a last frame with `FIN=1`. Control frames may appear between fragments.
- Close payload: 2-byte status code (big-endian) plus optional UTF-8 reason. Common codes: 1000 normal, 1002 protocol error, 1007 invalid data (bad UTF-8), 1009 message too big.

*Figure: the close handshake: either side sends a close frame with a status code, the other answers with its own close frame, and the TCP connection closes after both have been sent.*

```mermaid
stateDiagram-v2
    [*] --> Connecting
    Connecting --> Open: 101 sent
    Open --> Closing: close frame sent or received
    Closing --> Closed: both close frames exchanged
    Open --> Closed: protocol error (close 1002) or socket lost
    Closed --> [*]
```

## What to build

Node.js: edit `node/starter/index.mjs` (run the tests with `npm run project -- websocket-server`).

1. `acceptKey(key)`: the accept value for a client key.
2. `encodeFrame({ fin = true, opcode, payload, maskKey })`: returns a Buffer. `payload` is a Buffer. Use the shortest length encoding. Mask only when `maskKey` (4-byte Buffer) is given.
3. `class FrameParser({ requireMask, maxPayload })` with `push(chunk)` returning an array of complete frames `{ fin, opcode, payload }` (payload already unmasked). Frames may arrive split at any byte boundary or several per chunk. Throw `ProtocolError` (provided, has a close `code`) for: any RSV bit set (1002), unknown opcode (1002), unmasked frame when `requireMask` (1002), fragmented or oversized control frame (1002), 64-bit length with the top bit set (1002), payload larger than `maxPayload` (1009, throw as soon as the header is read, before buffering the payload).
4. `createWebSocketServer({ server, maxPayload = 1 MiB, onConnection })` attaches to an `http.Server`'s `upgrade` event.
   - Invalid handshakes get a plain HTTP response and the socket is closed: not `GET`, missing/incorrect `Upgrade`/`Connection` headers, or a missing or malformed `Sec-WebSocket-Key` (must be base64 of 16 bytes) → `400`; `Sec-WebSocket-Version` other than `13` → `426` with `Sec-WebSocket-Version: 13`.
   - On success write the `101` response and call `onConnection(conn)`.
   - `conn.send(data)`: a string is sent as text, a Buffer as binary. `conn.ping(buf)`. `conn.close(code = 1000, reason = '')`. Callbacks the user may assign: `conn.onMessage = (data, isBinary) => {}` (text delivered as string) and `conn.onClose = (code, reason) => {}`.
   - Reassemble fragmented messages. Reject text that is not valid UTF-8 with close code 1007.
   - Answer a ping with a pong carrying the same payload. Ignore pongs.
   - Closing: when the peer sends a close frame, echo a close frame with the same code, close the socket and call `onClose` once. When you call `conn.close()`, send a close frame, wait for the peer's close (or 2 s), then end the socket. Protocol errors send a close frame with the error's code. If the TCP socket dies without a close frame, call `onClose(1006)`.
5. `attachChat(server)` builds a chat on top. Messages are JSON text frames:
   - client `{ "type": "join", "room": "r1", "name": "ann" }` → that client gets `{ "type": "joined", "room": "r1", "members": ["ann"] }`; others in the room get `{ "type": "joined-notice", "name": "ann" }`. A duplicate name in the room or a second join gets `{ "type": "error", "message": "..." }`.
   - client `{ "type": "say", "text": "hi" }` → everyone in the room, including the sender, gets `{ "type": "message", "room": "r1", "from": "ann", "text": "hi" }`. Text over 500 characters, or saying before joining, gets an error message.
   - When a member's connection closes, the room gets `{ "type": "left", "name": "ann" }`.
   - Invalid JSON gets an error message and the connection stays open.

## Tips

- Keep leftover bytes between `push` calls; a header can be split after any byte.
- Read the length with `buf.readUInt16BE` / `buf.readBigUInt64BE`. Convert to Number only after checking it is below `maxPayload`.
- `http.Server` keeps sockets half-open (`allowHalfOpen`), so when the peer disappears you get `'end'` but never `'close'` unless you call `socket.end()` yourself.
- Do not `socket.write` after the socket has ended; track a `closed` flag.
- Test your parser against hand-built byte arrays before touching the network.
- The RFC is short and readable: [RFC 6455](https://www.rfc-editor.org/rfc/rfc6455.html), sections 1.3 (handshake), 5.2 (framing), 5.5 (control frames), 7.4 (close codes).

## Stretch goals

Per-message deflate (`permessage-deflate`), a heartbeat that drops dead peers, backpressure (stop reading when `socket.write` returns false), a client implementation.
