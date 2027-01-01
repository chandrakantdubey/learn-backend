# WebSocket server from raw bytes: Go

Specification: [../README.md](../README.md). Edit `go/starter/websocketserver.go` (package `websocketserver`).

```bash
npm run project -- websocket-server --lang go              # your starter
npm run project -- websocket-server --lang go --reference  # the reference
```

Standard library only: `net/http` (for `Hijack`), `crypto/sha1`, `encoding/base64`, `encoding/binary`, `encoding/json`, `bufio`. The tests run with `-race`.

## API

| Specification (JavaScript) | Go |
|---|---|
| `GUID`, `ProtocolError` | `const GUID`; `*ProtocolError{Code int, Message string}` implements `error` |
| `acceptKey(key)` | `AcceptKey(key string) string` |
| `encodeFrame({ fin, opcode, payload, maskKey })` | `EncodeFrame(f Frame, maskKey []byte) []byte`. `Frame{Fin, Opcode, Payload}`: `Fin` defaults to `false` in Go, so set `Fin: true` for a normal frame. Mask only when `maskKey` has 4 bytes. |
| `new FrameParser({ requireMask, maxPayload })` | `NewFrameParser(requireMask bool, maxPayload int) *FrameParser` |
| `parser.push(chunk)` | `(*FrameParser).Push(chunk []byte) ([]Frame, error)`. The error is a `*ProtocolError`. |
| opcodes | `OpContinuation`, `OpText`, `OpBinary`, `OpClose`, `OpPing`, `OpPong` |
| `createWebSocketServer({ server, maxPayload, onConnection })` | `NewWebSocketServer(Options{MaxPayload, OnConnection}) http.Handler`. `MaxPayload` 0 means `DefaultMaxPayload`. `OnConnection func(conn *Conn, req *http.Request)`. |
| `attachChat(server)` | `NewChatServer() http.Handler` |
| `conn.send(string)` / `conn.send(Buffer)` | `conn.SendText(string)` / `conn.SendBinary([]byte)` |
| `conn.ping(buf)` | `conn.Ping([]byte)` |
| `conn.close(code, reason)` | `conn.Close(code int, reason string)` |
| `conn.onMessage = (data, isBinary) => {}` | field `OnMessage func(data []byte, isBinary bool)`. Text messages are valid UTF-8 bytes. |
| `conn.onClose = (code, reason) => {}` | field `OnClose func(code int, reason string)` |

The starter provides `GUID`, `DefaultMaxPayload`, `CloseTimeout`, the opcode constants, `ProtocolError`, `Frame`, `FrameParser` with its constructor, `Conn`'s exported fields and `Options`.

## Notes

- The Node.js version attaches to the `upgrade` event. In Go, `NewWebSocketServer` is an ordinary `http.Handler`. Validate the request, answer invalid ones with `400` or `426` (set `Connection: close`), then call `http.Hijacker.Hijack()` and write the `101` response on the raw `net.Conn`.
- `Hijack` also returns a `*bufio.ReadWriter`. Its reader may already contain bytes that followed the headers: read frames from that reader, not from the `net.Conn`. Clear the connection deadlines after hijacking.
- `OnConnection` is called on the request goroutine before the read loop starts, so assign `OnMessage` and `OnClose` there without a lock. Both callbacks run on that goroutine. `SendText`, `SendBinary`, `Ping` and `Close` may be called from any goroutine: guard writes with a mutex.
- `Close` waits for the peer's close frame for `CloseTimeout` (use `time.AfterFunc`), then closes the socket. A read error without a close frame calls `OnClose(1006, "")`.
- After sending a close frame, call `CloseWrite` on the `*net.TCPConn` and drain input briefly before `Close`. Closing with unread input resets the connection and the peer may lose your close frame.
- The chat limit of 500 counts runes (JavaScript counts UTF-16 units). The tests only use ASCII.
- The test helpers recover panics, so an unimplemented starter fails each test instead of aborting the run.
