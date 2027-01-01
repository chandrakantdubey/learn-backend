# Multiplayer game server (authoritative, deterministic)

Build the server of a small real-time arena shooter: players move, shoot each other, die, respawn and see only what is near them. You write a deterministic simulation (the "world"), then put it behind a TCP server that speaks newline-delimited JSON and broadcasts a snapshot every tick. This is the architecture of most online action games.

## Background

**Authoritative server.** Clients are untrusted. They send *inputs* ("I am holding right", "I fired in this direction"), never positions or damage. The server owns the truth, runs the simulation, and tells clients what happened. A cheating client can lie about its input but cannot teleport or deal extra damage.

**Fixed tick.** The world advances in equal steps (here 50 ms = 20 ticks per second), independent of how fast machines render or how packets arrive. Every quantity is "per tick", so the simulation is a pure function of its inputs.

**Determinism.** Same seed, same inputs in the same order give exactly the same world. That makes the simulation testable, replayable (bug reports, spectating, lockstep netcode) and debuggable. All randomness comes from a seeded generator, and iteration order is fixed (players in join order, bullets in creation order). No `Math.random()`, no `Date.now()` inside the world.

**Input sequence numbers and prediction.** To feel responsive a client moves its own player immediately ("client-side prediction") and later reconciles with the server. Each input carries an increasing `seq`; every snapshot tells the client `ackSeq`, the last input the server accepted. The client discards acknowledged inputs and replays the rest on top of the server's position. The server must therefore ignore stale or duplicate inputs (lower or equal `seq`).

**Interest management.** Sending the whole world to everyone wastes bandwidth and enables wall-hack style cheats (a client that never receives far-away players cannot reveal them). Each snapshot contains only entities within a view radius of the receiving player.

**Anti-cheat basics.** Clamp input magnitudes (a vector of length 5 must not move 5 times as far), normalize diagonals, enforce the weapon cooldown on the server, ignore non-finite numbers, bound message sizes.

## The game

All numbers are per the world's `tickMs` (50 by default). With `step = tickMs / 1000`:

| Constant | Value |
|---|---|
| Player speed | 200 units/second, so `200 * step` units per tick (10 at 50 ms) |
| Player radius | 15 |
| Bullet speed | 500 units/second (25 per tick) |
| Bullet life | 40 ticks |
| Damage / max HP | 25 / 100 (four hits kill) |
| Shot cooldown | 5 ticks between shots |
| Respawn delay | 40 ticks after death |
| View radius | 300 units |

World size defaults to 1000 x 1000; positions are clamped to `[0, width] x [0, height]`.

### Tick order (exactly this, for determinism)

1. **Respawns:** a dead player whose respawn tick has come returns with full HP at a position drawn from the world's RNG.
2. **Movement:** each alive player (join order) moves by their current *move intent* (`dx, dy`), which persists until a new input replaces it. Intent vectors longer than 1 are normalized to length 1; shorter vectors move proportionally. Then clamp to the world.
3. **Shooting:** each alive player (join order) with a pending *shot intent* (consumed every tick, fired or not) fires if `tick - lastShotTick >= 5`: a bullet is created at the player's position travelling along the normalized aim direction.
4. **Bullets** (creation order): move by one tick's travel. A bullet hits the alive player (other than its owner) closest to the bullet's *path segment* from old to new position, if within the player radius: choose the player whose closest-approach parameter `t` along the segment is smallest (ties: earlier joiner). Testing the whole segment, not just the end point, stops fast bullets from tunnelling through players. A hit removes the bullet and deals damage; at 0 HP the player dies (`alive = false`, respawn scheduled) and the owner's score increases by 1.
5. **Expiry:** bullets that left the world, or have lived 40 ticks, are removed. A bullet's age is the number of ticks it has moved; it is removed once its age reaches 40.

*Figure: each server tick applies the inputs received since the last tick, then runs the steps in a fixed order so every replay of the same inputs produces the same world, and sends each player a snapshot of what is near them.*

```mermaid
flowchart LR
    IN["inputs queued<br>since last tick"] --> R["1 respawns"]
    R --> MV["2 movement"]
    MV --> SH["3 shooting"]
    SH --> BU["4 bullets: swept hits"]
    BU --> EX["5 expiry"]
    EX --> SNAP["snapshots per player<br>interest radius only"]
    SNAP --> NEXT["next tick"]
```

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- multiplayer-game`).

1. `createRng(seed)` returns `{ next(), int(n) }`: the **mulberry32** generator (`next()` in `[0, 1)`; `int(n)` is `Math.floor(next() * n)`). The test compares against a known implementation.
2. `createWorld({ width = 1000, height = 1000, seed = 1, tickMs = 50 })` with:
   - `join(id, name, { x, y } = {})` adds a player (spawn from the RNG, `50 + int(width - 100)` for x and similarly for y, unless given). Throws `Error` for a duplicate id. `leave(id)` removes the player and their bullets keep flying.
   - `input(id, { seq, dx, dy, shoot })` returns `{ accepted: true }` or `{ accepted: false, reason }`. Rules: unknown id, `seq` not an integer greater than the player's last accepted `seq`, non-finite `dx`/`dy` (missing means 0) or a `shoot` that is not `{ x, y }` with finite numbers and non-zero length are all rejected and change nothing. Accepted inputs set the move intent and, if `shoot` is present, the pending shot; they set `ackSeq = seq`. Dead players may send inputs but do not move or shoot.
   - `tick()` runs the tick order above and returns the new tick number.
   - `snapshot(id)` returns `{ tick, you: { id, name, x, y, hp, score, alive, ackSeq }, players: [{ id, name, x, y, hp, alive }], bullets: [{ id, owner, x, y }], leaderboard: [{ name, score }] }`. `players` are the *other* players within the view radius of the viewer (dead ones too), in join order; `bullets` likewise. `leaderboard` is the top 5 players in the whole world by score descending, then name ascending.
   - `state()` returns the complete world as plain JSON-able data (used to test determinism).
3. `createGameServer({ tickMs = 50, seed = 1, width, height })` returns `{ listen(port = 0), tick(), start(), stop(), close(), world }`. It speaks newline-delimited JSON over TCP:
   - client to server: `{"type":"join","name":"ann"}` first, then `{"type":"input","seq":1,"dx":1,"dy":0,"shoot":{"x":1,"y":0}}`.
   - server to client: `{"type":"welcome","id":"p1","tickMs":50,"width":1000,"height":1000}` after a valid join (ids are `p1`, `p2`, ... in connection order); after **every** `tick()` each joined client receives `{"type":"snapshot", ...snapshot}`; `{"type":"error","message":"..."}` for protocol problems.
   - Errors (the connection stays open): invalid JSON, an unknown `type`, an `input` before `join`, a second `join`, a name that is not 1-16 characters of letters, digits, `_` or `-`, and rejected inputs (`message` contains the reason). A line longer than 4096 bytes closes the connection.
   - Lines may arrive split across TCP chunks or several per chunk. A disconnect removes the player.
   - `tick()` advances the world once and sends snapshots; `start()` / `stop()` run it on a timer. Tests call `tick()` directly. `listen` resolves to the port; `close()` closes everything and stops the timer.

## Tips

- Use one `Map` for players (insertion order is join order) and an array for bullets.
- Closest point on segment `a` to `b` from point `c`: `t = clamp(dot(c - a, b - a) / dot(b - a, b - a), 0, 1)`. Guard against a zero-length segment.
- The line splitter is the same technique as the frame decoder in lesson 03.05: keep a string buffer, cut at `\n`.
- Never trust the input: validate types before using them, and make `input` atomic (all checks first, then mutate).

## Stretch goals

Client-side prediction in a headless bot, lag compensation (rewind the world to the shooter's view time), delta-compressed snapshots, a binary protocol, a WebSocket transport (reuse the websocket-server project) with a canvas client, rooms and matchmaking, walls with collision, power-ups, a replay recorder using the deterministic world.
