"""Raft consensus node: leader election, log replication, persistence.

Time is driven by tick(ms) and messages by receive(sender, message), so a test can run
the node deterministically. The node is not thread-safe: call it from one thread.
"""

import copy
import random as _random

FOLLOWER = "follower"
CANDIDATE = "candidate"
LEADER = "leader"


class Node:
    def __init__(self, node_id, peers, send, storage, random=None,
                 election_timeout_ms=(150, 300), heartbeat_ms=50, apply=None):
        self._id = node_id
        self._peers = list(peers)
        self._send = send
        self._storage = storage
        self._random = random or _random.random
        self._timeout_range = election_timeout_ms
        self._heartbeat_ms = heartbeat_ms
        self._apply = apply or (lambda command, index: None)

        saved = storage.load() or {}
        self._term = saved.get("current_term", 0)
        self._voted_for = saved.get("voted_for")
        self._log = copy.deepcopy(saved.get("log", []))  # entry i lives at index i + 1

        self._state = FOLLOWER
        self._leader_id = None
        self._commit_index = 0
        self._last_applied = 0
        self._votes = set()
        self._next_index = {}
        self._match_index = {}
        self._election_elapsed = 0
        self._heartbeat_elapsed = 0
        self._election_timeout = self._pick_timeout()
        self._majority = (len(self._peers) + 1) // 2 + 1

    # ---- read-only state

    @property
    def id(self):
        return self._id

    @property
    def state(self):
        return self._state

    @property
    def term(self):
        return self._term

    @property
    def voted_for(self):
        return self._voted_for

    @property
    def leader_id(self):
        return self._leader_id

    @property
    def commit_index(self):
        return self._commit_index

    @property
    def log(self):
        return copy.deepcopy(self._log)

    # ---- public operations

    def tick(self, ms):
        if self._state == LEADER:
            self._heartbeat_elapsed += ms
            if self._heartbeat_elapsed >= self._heartbeat_ms:
                self._heartbeat_elapsed = 0
                for peer in self._peers:
                    self._replicate(peer)
        else:
            self._election_elapsed += ms
            if self._election_elapsed >= self._election_timeout:
                self._start_election()

    def receive(self, sender, message):
        handler = {
            "request_vote": self._on_request_vote,
            "vote_reply": self._on_vote_reply,
            "append_entries": self._on_append_entries,
            "append_reply": self._on_append_reply,
        }.get(message.get("type"))
        if handler:
            handler(sender, message)

    def propose(self, command):
        if self._state != LEADER:
            return {"ok": False, "leader_id": self._leader_id}
        self._log.append({"term": self._term, "command": copy.deepcopy(command)})
        self._persist()
        for peer in self._peers:
            self._replicate(peer)
        self._advance_commit()
        return {"ok": True, "index": len(self._log), "term": self._term}

    # ---- helpers

    def _pick_timeout(self):
        lo, hi = self._timeout_range
        return lo + self._random() * (hi - lo)

    def _persist(self):
        self._storage.save(copy.deepcopy(
            {"current_term": self._term, "voted_for": self._voted_for, "log": self._log}))

    def _reset_election_timer(self):
        self._election_elapsed = 0
        self._election_timeout = self._pick_timeout()

    def _last_log_index(self):
        return len(self._log)

    def _last_log_term(self):
        return self._log[-1]["term"] if self._log else 0

    def _step_down(self, term):
        if term > self._term:
            self._term = term
            self._voted_for = None
            self._persist()
        if self._state != FOLLOWER:
            self._state = FOLLOWER
            self._reset_election_timer()

    def _start_election(self):
        self._state = CANDIDATE
        self._term += 1
        self._voted_for = self._id
        self._leader_id = None
        self._votes = {self._id}
        self._persist()
        self._reset_election_timer()
        if len(self._votes) >= self._majority:
            self._become_leader()
            return
        for peer in self._peers:
            self._send(peer, {
                "type": "request_vote",
                "term": self._term,
                "candidate_id": self._id,
                "last_log_index": self._last_log_index(),
                "last_log_term": self._last_log_term(),
            })

    def _become_leader(self):
        self._state = LEADER
        self._leader_id = self._id
        self._heartbeat_elapsed = 0
        for peer in self._peers:
            self._next_index[peer] = len(self._log) + 1
            self._match_index[peer] = 0
        for peer in self._peers:
            self._replicate(peer)
        self._advance_commit()

    def _replicate(self, peer):
        prev = self._next_index[peer] - 1
        self._send(peer, {
            "type": "append_entries",
            "term": self._term,
            "leader_id": self._id,
            "prev_log_index": prev,
            "prev_log_term": self._log[prev - 1]["term"] if prev > 0 else 0,
            "entries": copy.deepcopy(self._log[prev:]),
            "leader_commit": self._commit_index,
        })

    def _apply_committed(self):
        while self._last_applied < self._commit_index:
            self._last_applied += 1
            self._apply(copy.deepcopy(self._log[self._last_applied - 1]["command"]),
                        self._last_applied)

    def _advance_commit(self):
        n = len(self._log)
        while n > self._commit_index:
            if self._log[n - 1]["term"] != self._term:
                break  # only commit entries of the current term by counting
            count = 1 + sum(1 for p in self._peers if self._match_index[p] >= n)
            if count >= self._majority:
                self._commit_index = n
                self._apply_committed()
                break
            n -= 1

    # ---- message handlers

    def _on_request_vote(self, sender, m):
        if m["term"] > self._term:
            self._step_down(m["term"])
        granted = False
        if m["term"] == self._term and self._voted_for in (None, m["candidate_id"]):
            up_to_date = (m["last_log_term"] > self._last_log_term()
                          or (m["last_log_term"] == self._last_log_term()
                              and m["last_log_index"] >= self._last_log_index()))
            if up_to_date:
                granted = True
                self._voted_for = m["candidate_id"]
                self._persist()
                self._reset_election_timer()
        self._send(sender, {"type": "vote_reply", "term": self._term, "granted": granted})

    def _on_vote_reply(self, sender, m):
        if m["term"] > self._term:
            self._step_down(m["term"])
            return
        if self._state != CANDIDATE or m["term"] != self._term or not m["granted"]:
            return
        self._votes.add(sender)
        if len(self._votes) >= self._majority:
            self._become_leader()

    def _reply_append(self, sender, success, match):
        self._send(sender, {"type": "append_reply", "term": self._term,
                            "success": success, "match_index": match})

    def _on_append_entries(self, sender, m):
        if m["term"] < self._term:
            self._reply_append(sender, False, 0)
            return
        self._step_down(m["term"])
        self._leader_id = m["leader_id"]
        self._reset_election_timer()

        prev = m["prev_log_index"]
        if prev > len(self._log) or (prev > 0 and self._log[prev - 1]["term"] != m["prev_log_term"]):
            self._reply_append(sender, False, 0)
            return
        changed = False
        for i, entry in enumerate(m["entries"]):
            index = prev + 1 + i
            if index <= len(self._log) and self._log[index - 1]["term"] != entry["term"]:
                del self._log[index - 1:]
                changed = True
            if index > len(self._log):
                self._log.append(copy.deepcopy(entry))
                changed = True
        if changed:
            self._persist()
        match = prev + len(m["entries"])
        if m["leader_commit"] > self._commit_index:
            self._commit_index = min(m["leader_commit"], match)
            self._apply_committed()
        self._reply_append(sender, True, match)

    def _on_append_reply(self, sender, m):
        if m["term"] > self._term:
            self._step_down(m["term"])
            return
        if self._state != LEADER or m["term"] != self._term:
            return
        if m["success"]:
            self._match_index[sender] = max(self._match_index[sender], m["match_index"])
            self._next_index[sender] = self._match_index[sender] + 1
            self._advance_commit()
        else:
            self._next_index[sender] = max(1, self._next_index[sender] - 1)
            self._replicate(sender)


def create_node(node_id, peers, send, storage, random=None,
                election_timeout_ms=(150, 300), heartbeat_ms=50, apply=None):
    """Build a Raft node. See README.md for the contract."""
    return Node(node_id, peers, send, storage, random, election_timeout_ms, heartbeat_ms, apply)
