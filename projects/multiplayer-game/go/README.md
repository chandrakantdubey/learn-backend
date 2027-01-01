# Multiplayer game server in Go

Specification: [../README.md](../README.md). Edit `starter/game.go`.

```bash
npm run project -- multiplayer-game --lang go              # your code
npm run project -- multiplayer-game --lang go --reference  # the reference solution
```

The package is `multiplayergame`. The tests run with `-race`.

## API

| Specification (JavaScript) | Go |
|---|---|
| `CONFIG.PLAYER_SPEED`, ... | constants `PlayerSpeed`, `PlayerRadius`, `BulletSpeed`, `BulletTTLTicks`, `BulletDamage`, `MaxHP`, `ShotCooldownTicks`, `RespawnTicks`, `ViewRadius`; provided |
| `createRng(seed)` | `NewRng(seed int) *Rng` with `Next() float64` and `Int(n int) int`; mulberry32 on `uint32`, low 32 bits of the seed |
| `createWorld({ width, height, seed, tickMs })` | `NewWorld(WorldOptions{Width, Height float64; Seed int; TickMs float64}) *World`; zero `Width`, `Height`, `TickMs` mean 1000, 1000, 50; `Seed` is used as given (zero is a valid seed) |
| `join(id, name, { x, y })` | `Join(id, name string, spawn *Point) error`; `nil` spawns from the RNG; a duplicate id returns an error wrapping `ErrDuplicatePlayer` |
| `leave(id)` | `Leave(id string)` |
| `input(id, message)` | `Input(id string, msg map[string]any) InputResult{Accepted bool; Reason string}` |
| `tick()` | `Tick() int` |
| `snapshot(id)` | `Snapshot(id string) (Snapshot, error)`; an unknown id returns an error wrapping `ErrUnknownPlayer` |
| `state()` | `State() State`: plain structs with JSON tags, compared with `reflect.DeepEqual` in the determinism test |
| `createGameServer({ tickMs, seed, width, height })` | `NewGameServer(ServerOptions{TickMs float64; Seed int; Width, Height float64}) *GameServer`; zero values select the defaults as for the world |
| `server.listen(port)` | `Listen(port int) (int, error)`: binds `127.0.0.1`, returns the port |
| `server.tick()`, `start()`, `stop()`, `close()` | `Tick()`, `Start()`, `Stop()`, `Close() error` |
| `server.world` | `World() *World` |

Provided types: `Point`, `WorldOptions`, `InputResult`, `Self`, `PublicPlayer`, `BulletView`, `LeaderboardEntry`, `Snapshot`, `Vec`, `MoveIntent`, `PlayerState`, `BulletState`, `State`, `ServerOptions`, and the errors `ErrDuplicatePlayer` and `ErrUnknownPlayer`. The JSON tags give exactly the wire format of the specification (`ackSeq`, `tickMs`, and so on). Constant `MaxLine` (4096) is the longest unterminated line a client may have buffered.

## Notes

- **Input messages are maps.** `World.Input` takes the decoded JSON object, because the specification requires rejecting a string `seq`, a string `dx`, a `shoot` that is not an object and so on. Numbers may be `float64` (from `encoding/json`) or any Go integer or float type. A missing key and a `nil` value both mean "absent". A nil map is a rejected input. Accept `seq` only when it is a finite whole number greater than the last accepted one. Unlike JavaScript, a `seq` above 2^53 is rejected, because the server stores it as an `int64`.
- **Snapshots must encode empty lists as `[]`.** Initialize `Players`, `Bullets` and `Leaderboard` to empty, non-nil slices, or the JSON shows `null`. The server sends `{"type":"snapshot", ...}` by embedding `Snapshot` in a struct with a `Type` field.
- **Mulberry32 in Go.** Use `uint32` arithmetic: the wrap-around of `+` and `*` replaces JavaScript's `| 0` and `Math.imul`. `Int(n)` is `floor(Next() * n)`. The world draws `x` first, then `y`. `Width-100` is truncated to an integer for the draw.
- **Leaderboard order.** Sort by score descending, then by name in byte order (`<` on strings) instead of `localeCompare`.
- **Determinism.** Keep players in a slice in join order (a map alone iterates randomly), bullets in a slice in creation order, and never use `math/rand` or `time` inside the world.
- **Concurrency.** Connection goroutines call `Input` and `Leave` while another goroutine may call `Tick`. Guard the world with a `sync.Mutex`; `go test -race` checks this. In the server, handle all complete lines of a read under one lock, so a tick never sees half of a batch. Give each write a deadline (for example one second) so a client that stops reading cannot stall the tick.
- **Connection reader.** Read into a byte buffer, cut at `'\n'`, trim, skip empty lines, handle each line, and only then check whether the unterminated remainder exceeds `MaxLine`; if so close the connection. A disconnect must call `World.Leave` exactly once.
- **Errors.** The messages the tests look for: `invalid JSON`, `expected a JSON object`, `unknown message type`, `join first`, `already joined`, `name must be 1-16 characters...`, and `input rejected: <reason>`.
- **Shutdown.** `Close` must stop the ticker goroutine, close the listener and all connections, and wait for the goroutines to return (`sync.WaitGroup`). The tests call it from `t.Cleanup`.
- **Ticker.** `Start` uses `time.NewTicker(tickMs)`. Tests only use it once, with `TickMs` 20, and call `Tick` directly everywhere else.
