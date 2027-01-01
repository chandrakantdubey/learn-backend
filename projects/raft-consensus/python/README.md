# Raft consensus: Python

Specification: [../README.md](../README.md). Edit `starter/raft_consensus.py`.

```bash
npm run project -- raft-consensus --lang python              # your starter
npm run project -- raft-consensus --lang python --reference  # the reference solution
```

## API

```python
create_node(node_id, peers, send, storage, random=None,
            election_timeout_ms=(150, 300), heartbeat_ms=50, apply=None) -> node
```

| JavaScript | Python |
|---|---|
| `createNode({ id, ... })` | `create_node(node_id, ...)`, keyword arguments |
| `random` default `Math.random` | `random=None` means `random.random` |
| `electionTimeoutMs` | `election_timeout_ms`, a `(min, max)` tuple |
| `heartbeatMs` | `heartbeat_ms` |
| `apply(command, index)` | `apply(command, index)`; `None` means no-op |
| `send(to, message)` | `send(to, message)`; `message` is a `dict` of JSON types |
| `storage.load()` returns `undefined` or state | `storage.load()` returns `None` or a state `dict` |

The node has these members:

| JavaScript | Python |
|---|---|
| `tick(ms)` | `tick(ms)` |
| `receive(from, message)` | `receive(sender, message)` |
| `propose(command)` | `propose(command)` returns `{"ok": True, "index": i, "term": t}` or `{"ok": False, "leader_id": id_or_None}` |
| `id`, `state`, `term`, `votedFor`, `leaderId`, `commitIndex` | properties `id`, `state`, `term`, `voted_for`, `leader_id`, `commit_index`. `None` replaces `null` |
| `log` | property `log`: a copy, a list of `{"term": int, "command": value}` dicts |

`state` is one of the constants `FOLLOWER`, `CANDIDATE`, `LEADER` (the strings `"follower"`, `"candidate"`, `"leader"`).

**Persisted shape.** `storage.save` receives `{"current_term": int, "voted_for": str | None, "log": [...]}`. The tests check that it matches the node's `term`, `voted_for` and `log` at the moment each message is sent.

**Messages.** You choose the shape. The tests drive one node by hand in one test (`test_node_votes_for_at_most_one_candidate_per_term`), so your node must accept this request and reply with a message that has `"granted": True` when it grants the vote:

```python
{"type": "request_vote", "term": 5, "candidate_id": "x", "last_log_index": 0, "last_log_term": 0}
```

The reference uses the types `request_vote`, `vote_reply`, `append_entries` and `append_reply`.

## Notes

- Use `copy.deepcopy` for everything you pass to `send`, `apply` or `storage.save`, and for the `log` property.
- Election timeouts are floats: `lo + random() * (hi - lo)`.
- A node is not thread-safe. The tests call it from one thread and need no locks.
- No real time, sockets or threads are used anywhere.
