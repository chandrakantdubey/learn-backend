# Redis-compatible server: Go

Specification: [../README.md](../README.md). Edit `go/starter/redis.go` (package `redisserver`).

```bash
npm run project -- redis-server --lang go              # your starter
npm run project -- redis-server --lang go --reference  # the reference
```

Standard library only: `net`, `context`, `sync`, `bufio`, `strconv`, `regexp` (for `KEYS` globs). The tests run with `-race`.

## API

| Specification (JavaScript) | Go |
|---|---|
| `class RespParser`, `push(chunk)` | `RespParser` (zero value ready), `(*RespParser).Push(chunk []byte) ([][]string, error)` |
| `Error('Protocol error...')` | `*ProtocolError{Msg string}`; `Error()` returns `"Protocol error: " + Msg` |
| `simple`, `error`, `integer` | `Simple(s string) string`, `Error(s string) string`, `Integer(n int64) string` |
| `bulk(strOrNull)` | `Bulk(s string) string` and `BulkOrNil(s string, ok bool) string` (nil bulk when `ok` is false) |
| `array(items)` | `Array(items []string) string`. Items are already-encoded replies; use `NilBulk` for a nil element |
| `createStore({ now })` | `NewStore(now func() int64) *Store`. `now` returns milliseconds; `nil` uses `time.Now().UnixMilli()` |
| `store.execute(args)` | `(*Store).Execute(args []string) string` |
| `createServer({ now })` | `Serve(ctx context.Context, ln net.Listener, now func() int64) error` |

Encoded replies are Go `string` values, which may hold arbitrary bytes. Write them with `io.WriteString(conn, reply)`.

The starter provides the limits (`maxBulk`, `maxArray`, `maxInline`), the fixed replies (`WrongType`, `NotInt`, `Syntax`, `NilBulk`), `ProtocolError`, the `entry` and `hash` types, and the `Store` struct.

## Notes

- `Serve` replaces the `net.Server` of the Node.js version. It blocks until `ctx` is cancelled or `Accept` fails. Then it closes the listener and every open connection, waits for the connection goroutines, and returns. The tests cancel the context and check that open clients see EOF.
- Start one goroutine per connection. Track the connections in a set guarded by a mutex so that shutdown can close them, and use a `sync.WaitGroup` to wait for the goroutines.
- `Store.Execute` holds `s.mu` for the whole command. Tests run concurrent `INCR` calls under `-race`.
- A hash keeps insertion order (`hash.order` plus `hash.values`), because `HGETALL` returns fields in the order they were added. `KEYS` uses the insertion order kept in `Store.order`.
- Replies for all commands found in one `Read` go out in one `Write`. `QUIT` writes the replies collected so far plus `+OK`, then closes.
- On a `*ProtocolError` write `Error("ERR " + err.Error())` and close.
- A line without CRLF longer than `maxInline` (64 KiB) is a protocol error. The Node.js text does not mention this limit.
- `TTL` rounds to the nearest second, half up: `(ms + 500) / 1000`.
- A client that resets the connection ends only its own goroutine.
