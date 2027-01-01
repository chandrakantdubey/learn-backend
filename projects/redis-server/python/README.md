# Redis-compatible server: Python

Specification: [../README.md](../README.md). Edit `python/starter/redis_server.py`.

```bash
npm run project -- redis-server --lang python              # your starter
npm run project -- redis-server --lang python --reference  # the reference
```

Standard library only: `socketserver`, `socket`, `threading`, `re` (for `KEYS` globs), `time`. Each connection runs in its own thread, like the Python HTTP lessons.

## API

| Specification (JavaScript) | Python |
|---|---|
| `class RespParser`, `push(chunk)` | `RespParser().push(chunk: bytes) -> list[list[str]]` |
| `Error('Protocol error...')` | `ProtocolError`, an `Exception` whose message starts with `Protocol error` |
| `simple(str)`, `error(str)`, `integer(n)` | `simple(text)`, `error(text)`, `integer(n)`, all return `bytes` |
| `bulk(strOrNull)` | `bulk(text)`: `None` gives the nil bulk `$-1\r\n` |
| `array(items)` | `array(items)`: items are `bytes` from the encoders, `None` becomes a nil bulk |
| `createStore({ now })` | `Store(now=None)`. `now()` returns milliseconds as an `int`; `None` uses the wall clock |
| `store.execute(args)` | `store.execute(args: list[str]) -> bytes` |
| `createServer({ now })` | `create_server(host="127.0.0.1", port=0, now=None)` returns a bound `socketserver.ThreadingTCPServer` with `daemon_threads = True` and a `store` attribute |

The starter provides the limits (`MAX_BULK`, `MAX_ARRAY`, `MAX_INLINE`), the fixed replies (`WRONGTYPE`, `NOT_INT`, `SYNTAX`), `ProtocolError`, the `_Entry` record, and the `Store` constructor (keyspace dict and lock).

## Notes

- `push` takes and returns bytes and strings: bulk payloads decode as UTF-8. A multi-byte character may be split across two `push` calls, so decode only after the whole bulk has arrived.
- The caller runs `serve_forever()` on a thread and later `shutdown()` and `server_close()`. `create_server` only binds. Port 0 lets the OS pick; read it from `server.server_address[1]`.
- Connections are handled on different threads, so `Store.execute` must hold `self._lock` for the whole command. Tests run concurrent `INCR` calls and expect no lost updates.
- Replies for all commands found in one `recv` go out in one `sendall`. `QUIT` sends the replies collected so far plus `+OK`, then returns from the handler, which closes the socket.
- On `ProtocolError` send `error("ERR " + str(exc))` and return. The message already starts with `Protocol error`.
- A line without CRLF longer than `MAX_INLINE` (64 KiB) is a protocol error, so a client cannot make the parser buffer without bound. The Node.js text does not mention this limit.
- The clock is in integer milliseconds. `TTL` rounds to the nearest second, half up (`(ms + 500) // 1000`).
- A dropped client (reset or closed socket) must end only its own thread. Catch `OSError` around `recv` and `sendall`.
