# WebSocket server from raw bytes: Python

Specification: [../README.md](../README.md). Edit `python/starter/websocket_server.py`.

```bash
npm run project -- websocket-server --lang python              # your starter
npm run project -- websocket-server --lang python --reference  # the reference
```

Standard library only: `socketserver`, `socket`, `hashlib`, `base64`, `struct`, `threading`, `http.client` (for `parse_headers`). Each connection runs in its own thread, like the Python HTTP lessons.

## API

| Specification (JavaScript) | Python |
|---|---|
| `acceptKey(key)` | `accept_key(key: str) -> str` |
| `encodeFrame({ fin, opcode, payload, maskKey })` | `encode_frame(opcode, payload=b"", *, fin=True, mask_key=None) -> bytes`. Mask only when `mask_key` (4 bytes) is given. |
| `new FrameParser({ requireMask, maxPayload })` | `FrameParser(require_mask=True, max_payload=1 << 20)` |
| `parser.push(chunk)` returns `{ fin, opcode, payload }` objects | `parser.push(chunk: bytes) -> list[Frame]`, where `Frame` is a dataclass with `fin`, `opcode`, `payload` |
| `ProtocolError` with `code` | `ProtocolError(message, code=1002)`, attribute `code` |
| `createWebSocketServer({ server, maxPayload, onConnection })` | `websocket_handler(*, max_payload=1 << 20, on_connection)` returns a `socketserver.StreamRequestHandler` class |
| `attachChat(server)` | `chat_handler()` returns a handler class for the chat server |
| `conn.send(data)` | `conn.send(data)`: `str` is sent as text, `bytes` as binary |
| `conn.ping(buf)` | `conn.ping(payload=b"")` |
| `conn.close(code, reason)` | `conn.close(code=1000, reason="")` |
| `conn.onMessage = (data, isBinary) => {}` | `conn.on_message = lambda data, is_binary: ...`. Text arrives as `str`, binary as `bytes`. |
| `conn.onClose = (code, reason) => {}` | `conn.on_close = lambda code, reason: ...` |

The provided parts of the starter are `GUID`, `DEFAULT_MAX_PAYLOAD`, `CLOSE_TIMEOUT`, `ProtocolError`, `Frame`, and the `Connection` skeleton.

Use the handler with a threading server:

```python
server = socketserver.ThreadingTCPServer(("127.0.0.1", 0), websocket_handler(on_connection=on_connection))
server.daemon_threads = True
threading.Thread(target=server.serve_forever, daemon=True).start()
```

## Notes

- The Node.js version attaches to the `upgrade` event of an `http.Server`. Python's `http.server` has no such hook, so the handler class parses the request line and headers itself (`self.rfile.readline()` plus `http.client.parse_headers`). Every request that is not a valid WebSocket upgrade gets a plain `400` or `426` response, as listed in the specification, and the connection closes. Write the response with `self.wfile` or `self.request.sendall`.
- Set `rbufsize = 0` on the handler class. The default buffered `rfile` can read ahead past the headers and swallow the first frame. Read frames with `self.request.recv()`.
- `on_connection(conn)` runs in the handler thread before the read loop starts. Assign `on_message` and `on_close` there. Both callbacks run on the connection's thread. `conn.send` may be called from any thread: guard writes with a lock.
- `conn.close()` waits for the peer's close frame for `CLOSE_TIMEOUT` seconds (use `threading.Timer`), then shuts the socket down. If the socket dies without a close frame, call `on_close(1006, "")`.
- After you send a close frame, call `shutdown(SHUT_WR)` and read until EOF (with a short timeout) before the handler returns. Closing a socket that still has unread input resets the connection and the peer may lose your close frame.
- Decode text with `bytes.decode("utf-8")` and send close code 1007 on `UnicodeDecodeError`.
- The chat limit of 500 counts characters (code points in Python, UTF-16 units in JavaScript). The tests only use ASCII.
- Tests open raw sockets to `127.0.0.1` on a port chosen by the OS and read with timeouts. They use no real waits longer than 50 ms.
