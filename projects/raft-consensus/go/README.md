# Raft consensus: Go

Specification: [../README.md](../README.md). Edit `starter/raft.go` (package `raftconsensus`).

```bash
npm run project -- raft-consensus --lang go              # your starter
npm run project -- raft-consensus --lang go --reference  # the reference solution
```

## API

```go
func NewNode(cfg Config) *Node
```

| JavaScript | Go |
|---|---|
| `createNode({ id, peers, ... })` | `NewNode(Config{ID, Peers, ...})` |
| `send(to, message)` | `Config.Send func(to string, m Message)` |
| `storage` | `Config.Storage`, interface `Storage{ Load() (PersistentState, bool); Save(PersistentState) }` |
| `random` | `Config.Random func() float64`; nil means `math/rand.Float64` |
| `electionTimeoutMs` | `Config.ElectionTimeout [2]time.Duration`; zero value means 150ms to 300ms |
| `heartbeatMs` | `Config.Heartbeat time.Duration`; zero means 50ms |
| `apply(command, index)` | `Config.Apply func(command any, index int)`; nil means no-op |
| `tick(ms)` | `(*Node).Tick(d time.Duration)` |
| `receive(from, message)` | `(*Node).Receive(from string, m Message)` |
| `propose(command)` | `(*Node).Propose(command any) ProposeResult` |
| `id`, `state`, `term`, `votedFor`, `leaderId`, `commitIndex` | methods `ID()`, `Role()`, `Term()`, `VotedFor()`, `LeaderID()`, `CommitIndex()` |
| `log` | method `Log() []Entry`, a copy |

Types, all provided in the starter:

```go
type Role string // Follower, Candidate, Leader

type Entry struct { Term int; Command any }

type PersistentState struct { CurrentTerm int; VotedFor string; Log []Entry }

type ProposeResult struct { OK bool; Index, Term int; LeaderID string }
```

`null` becomes the empty string: `VotedFor` and `LeaderID` are `""` when unset, so node ids must not be empty. `Storage.Load` returns `ok == false` when nothing was saved.

`ProposeResult` on a follower is `{OK: false, LeaderID: <last known leader or "">}`. On the leader it is `{OK: true, Index: i, Term: t}`.

**Persisted shape.** `Storage.Save` receives `PersistentState`. The tests check that it matches `Term()`, `VotedFor()` and `len(Log())` at the moment each message is sent.

**Messages.** `Message` is a struct with a `Type` string and the union of all fields. The starter defines it and the constants `MsgRequestVote`, `MsgVoteReply`, `MsgAppendEntries` and `MsgAppendReply`. A test drives one node by hand with `Message{Type: MsgRequestVote, Term: 5, CandidateID: "x"}` and expects a reply with `Type: MsgVoteReply` and `Granted: true` when the vote is granted. The cluster simulator copies `Entries` before queuing, so you need not worry about aliasing there, but copy them in your node anyway.

## Notes

- `Command` is `any`. The tests use strings and `map[string]any`. Copy commands that are maps or slices (`[]any`) before handing them to `Apply` or `Send`.
- A `Node` is not safe for concurrent use. The callbacks run inside `Tick`, `Receive` and `Propose`, so a mutex inside the node would deadlock when `Send` re-enters the node. The tests use one goroutine and no locks.
- No goroutines, timers, sockets or `context` are involved. Time only moves when the caller calls `Tick`.
- `min` and `max` are built in since Go 1.21.
