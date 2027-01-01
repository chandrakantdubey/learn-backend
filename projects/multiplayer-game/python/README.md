# Multiplayer game server: Python

Specification: [../README.md](../README.md). Edit `python/starter/multiplayer_game.py`.

```bash
npm run project -- multiplayer-game --lang python              # your starter
npm run project -- multiplayer-game --lang python --reference  # the reference
```

Standard library only: `socketserver`, `socket`, `threading`, `json`, `math`, `re`. Each connection runs in its own thread, like the Python HTTP lessons.

## API

| Specification (JavaScript) | Python |
|---|---|
| `CONFIG.PLAYER_SPEED`, `CONFIG.VIEW_RADIUS`, ... | Module constants with the same names: `PLAYER_SPEED`, `PLAYER_RADIUS`, `BULLET_SPEED`, `BULLET_TTL_TICKS`, `BULLET_DAMAGE`, `MAX_HP`, `SHOT_COOLDOWN_TICKS`, `RESPAWN_TICKS`, `VIEW_RADIUS` |
| `createRng(seed)` with `next()` and `int(n)` | `Rng(seed)` with `next() -> float` and `int(n) -> int` |
| `createWorld({ width, height, seed, tickMs })` | `World(width=1000, height=1000, seed=1, tick_ms=50)` |
| `world.join(id, name, { x, y })` | `world.join(id, name, x=None, y=None)`. Random spawn unless both `x` and `y` are given. Raises an exception for a duplicate id. |
| `world.leave(id)` | `world.leave(id)` |
| `world.input(id, { seq, dx, dy, shoot })` | `world.input(id, message) -> InputResult`. `message` is a `dict` with the JSON keys. `InputResult` is a dataclass with `accepted: bool` and `reason: str or None`. |
| `world.tick()` | `world.tick() -> int` |
| `world.snapshot(id)` | `world.snapshot(id) -> dict` with the wire keys (`tick`, `you`, `players`, `bullets`, `leaderboard`, and `ackSeq` inside `you`). Raises an exception for an unknown id. |
| `world.state()` | `world.state() -> dict`, a deep copy of the world: `{"tick", "players", "bullets"}`. Player entries have `score`, `hp`, and so on; bullets have `owner`. |
| `createGameServer({ tickMs, seed, width, height })` | `GameServer(tick_ms=50, seed=1, width=1000, height=1000)` with attribute `world` |
| `server.listen(port)` (promise of the port) | `server.listen(port=0) -> int`. Starts serving on a background thread and returns the port. |
| `server.tick()`, `start()`, `stop()`, `close()` | The same method names. |

Snapshots, `state()` and the network messages are plain dictionaries with the JavaScript key names (`ackSeq`, `tickMs`), because they are the JSON that goes over the wire. Function arguments use Python names (`tick_ms`).

The provided parts of the starter are the constants, `MAX_LINE_BYTES`, `NAME_PATTERN`, and the `InputResult` dataclass.

## Notes

- **mulberry32 in Python.** Integers do not wrap. Mask to 32 bits after every addition and multiplication (`& 0xFFFFFFFF`). `Math.imul(a, b)` is `(a * b) & 0xFFFFFFFF`, and `x >>> n` is `x >> n` on a value already masked to unsigned. `seed | 0` becomes `seed & 0xFFFFFFFF`. The test compares the generator to an independent implementation.
- **Validation.** `bool` is a subclass of `int` in Python: reject `True` and `False` as `seq`, `dx`, `dy`, `shoot.x` and `shoot.y`. JSON allows `1.0` for `seq`, and JavaScript treats it as an integer, so accept floats with an integer value. `None` (JSON `null`) for `dx`, `dy` or `shoot` means "not given". Python's `json.loads` also accepts `NaN` and `Infinity`, so the finite check matters on the wire.
- **Sorting.** The leaderboard sorts by score descending, then name ascending. The reference compares case-insensitively first (`str.casefold`), like `localeCompare` does for the allowed name characters. The tests use lowercase names.
- **Threads and locking.** `tick()` may be called from the test thread, the timer thread and handler threads run `join` and `input`. Guard the world and the client list with one `threading.RLock`, and guard writes to a socket with a per-client lock. The reference sends with `sendall` and ignores `OSError` for dead sockets.
- **Framing.** Keep a `bytes` buffer per connection, cut at `b"\n"`, and decode each complete line as UTF-8. Decoding whole lines (not chunks) keeps multi-byte characters that are split across TCP chunks intact. Close the connection when the unfinished part of the buffer is longer than 4096 bytes.
- **Errors.** `json.loads` raises `ValueError` for invalid JSON. A JSON array is answered with "unknown message type"; a scalar or `null` with "expected a JSON object".
- **Shutdown.** `close()` stops the timer (`threading.Event` with `wait(tick_ms / 1000)` as the loop condition), calls `shutdown()` and `server_close()` on the `socketserver`, and closes every client socket with `shutdown(SHUT_RDWR)` first, which unblocks handler threads waiting in `recv`. Use `daemon_threads = True`.
- Tests bind `127.0.0.1` on a port chosen by the OS, read with timeouts, wait for the server with polling (for example, until `ackSeq` shows the input arrived) and use no real waits longer than 60 ms.
