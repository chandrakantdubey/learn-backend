import copy
import os
import sys
import unittest
from collections import deque

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))
import raft_consensus as m  # noqa: E402


# ---------------------------------------------------------------- simulated cluster
# No real timers or sockets: time advances only through step(), messages are delivered in
# order with zero latency unless a link is blocked. Everything is deterministic.

def lcg(seed):
    state = [seed]

    def rnd():
        state[0] = (state[0] * 1664525 + 1013904223) % 4294967296
        return state[0] / 4294967296

    return rnd


class MemoryStorage:
    def __init__(self):
        self.data = None

    def load(self):
        return None if self.data is None else copy.deepcopy(self.data)

    def save(self, state):
        self.data = copy.deepcopy(state)


class Cluster:
    def __init__(self, tc, size, seed=1):
        self.tc = tc
        self.seed = seed
        self.ids = [f"n{i + 1}" for i in range(size)]
        self.nodes = {}
        self.storages = {}
        self.applied = {}
        self.blocked = set()
        self.down = set()
        self.queue = deque()
        self.leaders_by_term = {}
        for node_id in self.ids:
            self._start(node_id)

    def _start(self, node_id):
        if node_id not in self.storages:
            self.storages[node_id] = MemoryStorage()
        applied = []
        self.applied[node_id] = applied

        def send(to, msg):
            me = self.nodes.get(node_id)
            # Durability invariant: persistent state is saved before any message leaves.
            if me is not None:
                saved = self.storages[node_id].data
                self.tc.assertIsNotNone(saved, f"{node_id} sent a message before saving state")
                self.tc.assertEqual(saved["current_term"], me.term, f"{node_id} must persist its term before sending")
                self.tc.assertEqual(saved["voted_for"], me.voted_for, f"{node_id} must persist its vote before sending")
                self.tc.assertEqual(len(saved["log"]), len(me.log), f"{node_id} must persist its log before sending")
            if f"{node_id}>{to}" in self.blocked:
                return
            self.queue.append((node_id, to, copy.deepcopy(msg)))

        self.nodes[node_id] = m.create_node(
            node_id=node_id,
            peers=[p for p in self.ids if p != node_id],
            send=send,
            storage=self.storages[node_id],
            random=lcg(self.seed * 100 + int(node_id[1:])),
            apply=lambda command, index: applied.append(command),
        )

    def drain(self):
        guard = 0
        while self.queue:
            guard += 1
            self.tc.assertLess(guard, 100000, "message storm: the cluster never settles")
            sender, to, msg = self.queue.popleft()
            if to in self.down or f"{sender}>{to}" in self.blocked:
                continue
            self.nodes[to].receive(sender, msg)

    def node(self, node_id):
        return self.nodes[node_id]

    def up(self):
        return [i for i in self.ids if i not in self.down]

    def step(self, ms=10):
        for node_id in self.ids:
            if node_id in self.down:
                continue
            self.nodes[node_id].tick(ms)
            self.drain()
        for node_id in self.ids:
            if node_id in self.down:
                continue
            n = self.nodes[node_id]
            if n.state == "leader":
                self.leaders_by_term.setdefault(n.term, set()).add(node_id)

    def run(self, ms):
        for _ in range(0, ms, 10):
            self.step(10)

    def until(self, cond, max_ms=3000):
        for _ in range(0, max_ms, 10):
            if cond():
                return True
            self.step(10)
        return cond()

    def leaders(self):
        return [i for i in self.up() if self.nodes[i].state == "leader"]

    def leader(self):
        found = self.leaders()
        return self.nodes[found[0]] if len(found) == 1 else None

    def isolate(self, node_id):
        for o in self.ids:
            if o != node_id:
                self.blocked.add(f"{node_id}>{o}")
                self.blocked.add(f"{o}>{node_id}")

    def partition(self, group_a):
        for a in self.ids:
            for b in self.ids:
                if a != b and (a in group_a) != (b in group_a):
                    self.blocked.add(f"{a}>{b}")

    def heal(self):
        self.blocked.clear()

    def crash(self, node_id):
        self.down.add(node_id)

    def restart(self, node_id):
        self.down.discard(node_id)
        self._start(node_id)

    def assert_one_leader_per_term(self):
        for term, ids in self.leaders_by_term.items():
            self.tc.assertLessEqual(len(ids), 1, f"term {term} had leaders {sorted(ids)}")

    def all_applied(self, count):
        return all(len(self.applied[i]) == count for i in self.ids)


class RaftTest(unittest.TestCase):
    def cluster(self, size, seed=1):
        return Cluster(self, size, seed)

    def elect_leader(self, c):
        self.assertTrue(c.until(lambda: c.leader() is not None), "no leader was elected")
        return c.leader()

    # ------------------------------------------------------------ election

    def test_new_node_is_follower_in_term_zero_with_empty_log(self):
        c = self.cluster(3)
        n = c.node("n1")
        self.assertEqual(n.state, "follower")
        self.assertEqual(n.term, 0)
        self.assertIsNone(n.voted_for)
        self.assertEqual(n.log, [])
        self.assertEqual(n.commit_index, 0)

    def test_three_node_cluster_elects_one_leader_and_others_follow_it(self):
        c = self.cluster(3)
        leader = self.elect_leader(c)
        c.run(500)
        self.assertEqual(len(c.leaders()), 1)
        self.assertGreaterEqual(leader.term, 1)
        for i in c.ids:
            n = c.node(i)
            self.assertEqual(n.term, leader.term, f"{i} term")
            self.assertEqual(n.leader_id, leader.id, f"{i} leader_id")
            if n is not leader:
                self.assertEqual(n.state, "follower")
        c.assert_one_leader_per_term()

    def test_single_node_cluster_elects_itself_and_commits_alone(self):
        c = self.cluster(1)
        leader = self.elect_leader(c)
        r = leader.propose("solo")
        self.assertTrue(r["ok"])
        self.assertEqual(leader.commit_index, 1)
        self.assertEqual(c.applied["n1"], ["solo"])

    def test_election_works_for_many_seeds_and_sizes_with_one_leader_per_term(self):
        for size in (3, 5):
            for seed in range(1, 13):
                c = self.cluster(size, seed)
                self.elect_leader(c)
                c.run(300)
                c.assert_one_leader_per_term()

    def test_leader_that_loses_contact_is_replaced_and_steps_down_on_return(self):
        c = self.cluster(3)
        old = self.elect_leader(c)
        c.isolate(old.id)
        self.assertTrue(c.until(lambda: any(i != old.id and c.node(i).state == "leader" for i in c.up())), "no failover")
        fresh = next(c.node(i) for i in c.up() if i != old.id and c.node(i).state == "leader")
        self.assertGreater(fresh.term, old.term)
        c.heal()
        self.assertTrue(c.until(lambda: len(c.leaders()) == 1), "old leader did not step down")
        self.assertEqual(c.leader().id, fresh.id)
        self.assertEqual(c.node(old.id).state, "follower")
        self.assertEqual(c.node(old.id).term, fresh.term)
        c.assert_one_leader_per_term()

    def test_isolated_node_keeps_raising_its_term_but_cannot_become_leader(self):
        c = self.cluster(3)
        self.elect_leader(c)
        loner = next(i for i in c.ids if c.node(i).state != "leader")
        c.isolate(loner)
        c.run(2000)
        self.assertNotEqual(c.node(loner).state, "leader")
        self.assertGreater(c.node(loner).term, 1)

    def test_without_a_majority_there_is_no_leader(self):
        c = self.cluster(5)
        c.partition(["n1", "n2"])
        c.run(3000)
        leaders = c.leaders()
        self.assertTrue(all(i in ("n3", "n4", "n5") for i in leaders), f"minority leader {leaders}")

    # ------------------------------------------------------------ replication

    def test_proposals_on_a_follower_are_refused_and_name_the_leader(self):
        c = self.cluster(3)
        leader = self.elect_leader(c)
        c.run(200)
        follower = next(c.node(i) for i in c.ids if c.node(i) is not leader)
        self.assertEqual(follower.propose("x"), {"ok": False, "leader_id": leader.id})
        self.assertEqual(len(follower.log), 0)

    def test_committed_entry_reaches_every_node_in_order_exactly_once(self):
        c = self.cluster(3)
        leader = self.elect_leader(c)
        commands = ["a", "b", {"n": 3}]
        results = [leader.propose(cmd) for cmd in commands]
        self.assertEqual([r["index"] for r in results], [1, 2, 3])
        self.assertTrue(all(r["ok"] and r["term"] == leader.term for r in results))
        self.assertTrue(c.until(lambda: c.all_applied(3)), "entries not applied everywhere")
        for i in c.ids:
            self.assertEqual(c.applied[i], commands)
        c.run(300)
        for i in c.ids:
            self.assertEqual(len(c.applied[i]), 3)
        self.assertEqual(leader.commit_index, 3)
        self.assertEqual([e["command"] for e in leader.log], commands)

    def test_leader_waits_for_a_majority_before_committing(self):
        c = self.cluster(5)
        leader = self.elect_leader(c)
        c.run(200)
        others = [i for i in c.ids if i != leader.id]
        c.partition([leader.id, others[0]])  # leader plus one: only 2 of 5
        r = leader.propose("not yet")
        self.assertTrue(r["ok"])
        c.run(1000)
        self.assertEqual(leader.commit_index, 0)
        self.assertEqual(c.applied[leader.id], [])

    def test_commits_succeed_with_a_minority_of_nodes_down(self):
        c = self.cluster(5)
        leader = self.elect_leader(c)
        others = [i for i in c.ids if i != leader.id]
        c.crash(others[0])
        c.crash(others[1])
        leader.propose("still works")
        self.assertTrue(c.until(lambda: leader.commit_index == 1))
        self.assertEqual(c.applied[leader.id], ["still works"])

    def test_follower_that_missed_entries_catches_up_after_it_reconnects(self):
        c = self.cluster(3)
        leader = self.elect_leader(c)
        lagger = next(i for i in c.ids if i != leader.id)
        c.isolate(lagger)
        for i in range(5):
            leader.propose(f"e{i}")
        c.run(300)
        self.assertEqual(len(c.node(lagger).log), 0)
        c.heal()
        self.assertTrue(c.until(lambda: len(c.applied[lagger]) == 5), "follower did not catch up")
        self.assertEqual(c.applied[lagger], ["e0", "e1", "e2", "e3", "e4"])
        self.assertEqual(len(c.leaders()), 1)

    # ------------------------------------------------------------ safety

    def test_entry_only_on_a_deposed_minority_leader_is_discarded_and_committed_entries_survive(self):
        c = self.cluster(5)
        old = self.elect_leader(c)
        old.propose("committed-1")
        self.assertTrue(c.until(lambda: c.all_applied(1)))

        buddy = next(i for i in c.ids if i != old.id)
        majority = [i for i in c.ids if i != old.id and i != buddy]
        c.partition([old.id, buddy])
        self.assertTrue(old.propose("lost")["ok"])
        c.run(500)
        self.assertEqual(old.commit_index, 1, "minority leader must not commit")

        self.assertTrue(c.until(lambda: any(c.node(i).state == "leader" for i in majority)),
                        "majority side elected no leader")
        fresh = next(c.node(i) for i in majority if c.node(i).state == "leader")
        fresh.propose("committed-2")
        self.assertTrue(c.until(lambda: all(len(c.applied[i]) == 2 for i in majority)))

        c.heal()
        self.assertTrue(c.until(lambda: c.all_applied(2)), "cluster did not converge")
        for i in c.ids:
            self.assertEqual(c.applied[i], ["committed-1", "committed-2"], i)
            self.assertEqual([e["command"] for e in c.node(i).log], ["committed-1", "committed-2"], f"{i} log")
        self.assertEqual(len(c.leaders()), 1)
        c.assert_one_leader_per_term()

    def test_node_with_a_stale_log_cannot_win_an_election(self):
        c = self.cluster(3)
        leader = self.elect_leader(c)
        stale = next(i for i in c.ids if i != leader.id)
        c.isolate(stale)
        leader.propose("x")
        leader.propose("y")
        c.run(300)
        c.run(1000)  # stale keeps campaigning with a higher term
        c.heal()
        self.assertTrue(c.until(lambda: len(c.leaders()) == 1 and c.all_applied(2)), "no convergence")
        self.assertEqual([e["command"] for e in c.leader().log], ["x", "y"])
        self.assertEqual(c.applied[stale], ["x", "y"])
        c.assert_one_leader_per_term()

    def test_node_votes_for_at_most_one_candidate_per_term(self):
        sent = []

        class NoStorage:
            def load(self):
                return None

            def save(self, state):
                pass

        # Drive one node directly: two candidates ask for the same term.
        solo = m.create_node(node_id="v", peers=["x", "y"], storage=NoStorage(),
                             send=lambda to, msg: sent.append((to, msg)))

        def ask(candidate):
            return {"type": "request_vote", "term": 5, "candidate_id": candidate,
                    "last_log_index": 0, "last_log_term": 0}

        solo.receive("x", ask("x"))
        solo.receive("y", ask("y"))
        grants = [(to, msg) for to, msg in sent if msg.get("granted") is True]
        self.assertEqual(len(grants), 1)
        self.assertEqual(grants[0][0], "x")
        self.assertEqual(solo.voted_for, "x")
        self.assertEqual(solo.term, 5)

    # ------------------------------------------------------------ persistence

    def test_persistent_state_is_written_in_the_documented_shape(self):
        c = self.cluster(3)
        leader = self.elect_leader(c)
        leader.propose("keep")
        c.run(200)
        saved = c.storages[leader.id].data
        self.assertEqual(saved["current_term"], leader.term)
        self.assertEqual(saved["voted_for"], leader.id)
        self.assertEqual(saved["log"], [{"term": leader.term, "command": "keep"}])

    def test_restarted_node_keeps_term_vote_and_log_and_rejoins_without_disruption(self):
        c = self.cluster(3)
        leader = self.elect_leader(c)
        leader.propose("one")
        self.assertTrue(c.until(lambda: c.all_applied(1)))
        follower = next(i for i in c.ids if i != leader.id)
        before_term, before_vote = c.node(follower).term, c.node(follower).voted_for
        c.crash(follower)
        leader.propose("two")
        c.run(200)
        c.restart(follower)
        reborn = c.node(follower)
        self.assertEqual(reborn.state, "follower")
        self.assertEqual(reborn.term, before_term)
        self.assertEqual(reborn.voted_for, before_vote)
        self.assertEqual([e["command"] for e in reborn.log], ["one"])
        self.assertTrue(c.until(lambda: len(c.applied[follower]) == 2), "restarted node did not catch up")
        self.assertEqual(c.leader().id, leader.id)
        self.assertEqual(c.leader().term, leader.term, "a returning node must not force a new election")

    def test_whole_cluster_can_crash_and_restart_without_losing_committed_entries(self):
        c = self.cluster(3)
        leader = self.elect_leader(c)
        leader.propose("durable")
        self.assertTrue(c.until(lambda: c.all_applied(1)))
        for i in c.ids:
            c.crash(i)
        for i in c.ids:
            c.restart(i)
        again = self.elect_leader(c)
        self.assertGreater(again.term, leader.term)
        again.propose("after")
        self.assertTrue(c.until(lambda: all(c.applied[i] == ["durable", "after"] for i in c.ids)),
                        "state lost across restart")
        c.assert_one_leader_per_term()


if __name__ == "__main__":
    unittest.main()
