"""Implement a Raft node. See the project README for the contract.

Return an object with tick(ms), receive(sender, message), propose(command) and the
read-only attributes id, state, term, voted_for, leader_id, commit_index and log.
"""

FOLLOWER = "follower"
CANDIDATE = "candidate"
LEADER = "leader"


def create_node(node_id, peers, send, storage, random=None,
                election_timeout_ms=(150, 300), heartbeat_ms=50, apply=None):
    raise NotImplementedError("TODO: create_node")
