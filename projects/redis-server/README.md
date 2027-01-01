# Redis-compatible server (RESP over TCP)

Build a small in-memory data store that speaks the Redis wire protocol (RESP2), so the real `redis-cli` and any Redis client library can talk to it. You parse a byte stream, handle pipelined and split commands, and implement expiry and several data types.

## Background: RESP2

Everything is CRLF-terminated. The first byte tells the type:

| Prefix | Type | Example bytes | Meaning |
|---|---|---|---|
| `+` | simple string | `+OK\r\n` | status reply |
| `-` | error | `-ERR unknown command 'foo'\r\n` | error reply |
| `:` | integer | `:1000\r\n` | integer reply |
| `$` | bulk string | `$5\r\nhello\r\n` | length-prefixed binary-safe string; `$-1\r\n` is nil |
| `*` | array | `*2\r\n$3\r\nGET\r\n$1\r\nk\r\n` | array of other values; `*-1\r\n` is nil |

A client sends each command as an array of bulk strings. For humans, a server also accepts **inline commands**: a single line such as `PING\r\n` or `SET a 1\r\n`, split on whitespace.

Clients may **pipeline**: send many commands without waiting. TCP may split or merge them arbitrarily, so one `data` event can hold half a command or five commands. Replies must come back in order.

*Figure: the server reads bytes into a buffer, parses as many complete RESP values as it can, runs each command against the keyspace, and writes replies in order. Expired keys are removed when they are touched.*

```mermaid
flowchart LR
    SOCK["socket bytes"] --> BUF["buffer"]
    BUF --> PARSE{"complete RESP<br>array?"}
    PARSE -- "no" --> WAIT["wait for more bytes"]
    PARSE -- "yes" --> CMD["command + args"]
    CMD --> EXP{"key expired?"}
    EXP -- "yes" --> DEL["delete, treat as missing"]
    EXP -- "no" --> RUN["run on the keyspace<br>strings, lists, hashes"]
    DEL --> RUN
    RUN --> REPLY["RESP reply, in order"]
    REPLY --> BUF
```

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- redis-server`).

1. `class RespParser` with `push(chunk)` returning an array of commands, each an array of strings (bulk strings decoded as UTF-8). Support RESP arrays of bulk strings and inline commands. Keep partial input buffered. Throw `Error` with message starting `Protocol error` for malformed input (a bulk length that is not a number, a negative or over-512MB bulk length, an array element that is not a bulk string, `*` count above 1,048,576).
2. Reply encoders: `simple(str)`, `error(str)`, `integer(n)`, `bulk(strOrNull)`, `array(items)` where `items` are already-encoded replies (`Buffer`/string) or `null` for a nil array element (as a nil bulk).
3. `createStore({ now = Date.now })` returning `{ execute(args) }` which returns an encoded reply for one command. Command names are case-insensitive. Implement:
   - Connection: `PING [msg]`, `ECHO msg`.
   - Strings: `SET key value [EX seconds | PX ms] [NX | XX]`, `GET`, `DEL key...`, `EXISTS key...`, `INCR`, `DECR`, `INCRBY key n`, `APPEND`, `STRLEN`, `MGET key...`, `MSET key value...`.
   - Keys: `EXPIRE key seconds`, `PEXPIRE`, `TTL`, `PTTL`, `PERSIST`, `TYPE`, `KEYS pattern` (glob: `*`, `?`, `[abc]` ranges are optional), `DBSIZE`, `FLUSHALL`.
   - Lists: `LPUSH key v...`, `RPUSH`, `LPOP`, `RPOP`, `LLEN`, `LRANGE key start stop` (negative indexes count from the end; `stop` inclusive).
   - Hashes: `HSET key field value [field value ...]` (returns number of new fields), `HGET`, `HGETALL` (flat array), `HDEL`, `HLEN`.
   - Rules: `GET` on a list or hash replies `-WRONGTYPE Operation against a key holding the wrong kind of value`. `INCR` on a non-integer replies `-ERR value is not an integer or out of range`. Wrong argument count replies `-ERR wrong number of arguments for 'get' command` (lower-case command name). Unknown commands reply `-ERR unknown command 'foo'`. `SET` with `NX` that is not applied replies nil. `TTL` is `-2` for a missing key, `-1` for a key without expiry, else seconds rounded to the nearest integer; `PTTL` is exact milliseconds. Expired keys behave as missing (expire lazily on access). Setting a key with `SET` clears its TTL; `LPUSH`/`HSET` etc. keep it. Empty lists and hashes are deleted.
4. `createServer({ now })` returns a `net.Server` that parses per connection, executes commands in order, writes replies (batch the replies for one `data` event into one write), supports `QUIT` (reply `+OK`, then close), and on a protocol error writes an error reply and closes the connection.

## Try it with a real client

```bash
node -e "import('./projects/redis-server/node/reference/index.mjs').then(m => m.createServer().listen(6380))"
redis-cli -p 6380 set greeting hello
redis-cli -p 6380 get greeting
```

## Tips

- A parser is a state machine over a growing buffer. Parse from an offset, and only discard bytes once a full command is parsed; if the buffer ends mid-command, roll back and wait for more data.
- Bulk strings are length-prefixed: read exactly N bytes, then expect `\r\n`. Do not search for `\r\n` inside the payload. For simplicity decode as UTF-8 after you have the whole bulk (the length counts bytes).
- Keep the keyspace in a `Map` of `{ type, value, expiresAt }`.

## Stretch goals

`SUBSCRIBE`/`PUBLISH`, `MULTI`/`EXEC`, `SCAN`, an append-only file for persistence, active expiry with a timer, binary-safe values (`Buffer`).
