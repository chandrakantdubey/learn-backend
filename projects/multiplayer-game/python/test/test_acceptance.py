import json
import math
import os
import re
import socket
import sys
import threading
import time
import unittest

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))
import multiplayer_game as m  # noqa: E402


def near(a, b, eps=1e-9):
    return abs(a - b) <= eps


# ------------------------------------------------------------------ rng


def reference_mulberry32(seed):
    a = seed & 0xFFFFFFFF

    def imul(x, y):
        return (x * y) & 0xFFFFFFFF

    def next_value():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = imul(a ^ (a >> 15), 1 | a)
        t = ((t + imul(t ^ (t >> 7), 61 | t)) & 0xFFFFFFFF) ^ t
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296

    return next_value


class RngTest(unittest.TestCase):
    def test_mulberry32_deterministic_in_range_seed_dependent(self):
        ref = reference_mulberry32(12345)
        rng = m.Rng(12345)
        for _ in range(1000):
            self.assertEqual(rng.next(), ref())
        a, b, c = m.Rng(1), m.Rng(1), m.Rng(2)
        first = [a.next() for _ in range(10)]
        self.assertEqual(first, [b.next() for _ in range(10)])
        self.assertNotEqual(first, [c.next() for _ in range(10)])
        ints = [m.Rng(7).int(10) for _ in range(500)]
        self.assertTrue(all(isinstance(n, int) and 0 <= n < 10 for n in ints))
        r = m.Rng(9)
        self.assertEqual(len({r.int(6) for _ in range(500)}), 6)

    def test_negative_and_large_seeds_wrap_like_int32(self):
        self.assertEqual(m.Rng(-1).next(), reference_mulberry32(-1)())
        self.assertEqual(m.Rng(2**32 + 5).next(), m.Rng(5).next())


# ------------------------------------------------------------------ world


def world(**options):
    return m.World(**{"width": 1000, "height": 1000, "seed": 1, "tick_ms": 50, **options})


def me(w, id):
    return w.snapshot(id)["you"]


def pos(w, id):
    you = me(w, id)
    return [you["x"], you["y"]]


class WorldMovementTest(unittest.TestCase):
    def test_join_explicit_spawn_random_spawn_duplicates(self):
        w = world()
        w.join("a", "ann", 100, 200)
        self.assertEqual(me(w, "a"), {"id": "a", "name": "ann", "x": 100, "y": 200, "hp": 100,
                                      "score": 0, "alive": True, "ackSeq": 0})
        for i in range(30):
            w.join(f"r{i}", f"r{i}")
            you = me(w, f"r{i}")
            self.assertTrue(50 <= you["x"] < 950 and 50 <= you["y"] < 950, f"spawn {you['x']},{you['y']}")
            self.assertIsInstance(you["x"], int)
            self.assertIsInstance(you["y"], int)
        with self.assertRaises(Exception):
            w.join("a", "again")
        with self.assertRaises(Exception):
            w.snapshot("nobody")

    def test_random_spawns_come_from_the_seeded_rng(self):
        rng = m.Rng(5)
        w = world(seed=5)
        w.join("a", "a")
        self.assertEqual(pos(w, "a"), [50 + rng.int(900), 50 + rng.int(900)])

    def test_intent_persists_and_moves_10_units_per_tick(self):
        w = world()
        w.join("a", "a", 100, 100)
        self.assertEqual(w.input("a", {"seq": 1, "dx": 1, "dy": 0}), m.InputResult(True))
        w.tick()
        self.assertEqual(pos(w, "a"), [110, 100])
        w.tick()
        w.tick()
        self.assertEqual(me(w, "a")["x"], 130)
        w.input("a", {"seq": 2, "dx": 0, "dy": -1})
        w.tick()
        self.assertEqual(pos(w, "a"), [130, 90])
        w.input("a", {"seq": 3, "dx": 0, "dy": 0})
        w.tick()
        self.assertEqual(pos(w, "a"), [130, 90])
        self.assertEqual(me(w, "a")["ackSeq"], 3)
        self.assertEqual(w.snapshot("a")["tick"], 5)

    def test_speed_scales_with_tick_ms(self):
        w = world(tick_ms=100)
        w.join("a", "a", 0, 0)
        w.input("a", {"seq": 1, "dx": 1, "dy": 0})
        w.tick()
        self.assertEqual(me(w, "a")["x"], 20)

    def test_anti_cheat_clamps_normalizes_and_scales(self):
        w = world()
        for id in ("big", "diag", "half"):
            w.join(id, id, 500, 500)
        w.input("big", {"seq": 1, "dx": 50, "dy": 0})
        w.input("diag", {"seq": 1, "dx": 1, "dy": 1})
        w.input("half", {"seq": 1, "dx": 0.5, "dy": 0})
        w.tick()
        self.assertEqual(me(w, "big")["x"], 510)
        d = me(w, "diag")
        self.assertTrue(near(math.hypot(d["x"] - 500, d["y"] - 500), 10))
        self.assertTrue(near(d["x"], 500 + 10 / math.sqrt(2)))
        self.assertEqual(me(w, "half")["x"], 505)

    def test_players_cannot_leave_the_world(self):
        w = world()
        w.join("a", "a", 995, 5)
        w.input("a", {"seq": 1, "dx": 1, "dy": -1})
        for _ in range(5):
            w.tick()
        self.assertEqual(pos(w, "a"), [1000, 0])

    def test_input_validation(self):
        w = world()
        w.join("a", "a", 100, 100)
        self.assertTrue(w.input("a", {"seq": 5, "dx": 1, "dy": 0}).accepted)
        nan, inf = float("nan"), float("inf")
        bad_inputs = [
            {"seq": 5, "dx": 0, "dy": 1}, {"seq": 4, "dx": 0, "dy": 1}, {"seq": 1.5, "dx": 0, "dy": 1},
            {"seq": "9", "dx": 0, "dy": 1}, {"dx": 0, "dy": 1}, {"seq": True, "dx": 0, "dy": 1},
            {"seq": 6, "dx": nan, "dy": 0}, {"seq": 6, "dx": 0, "dy": inf}, {"seq": 6, "dx": "1", "dy": 0},
            {"seq": 6, "dx": True, "dy": 0},
            {"seq": 6, "dx": 1, "dy": 0, "shoot": {"x": 0, "y": 0}},
            {"seq": 6, "dx": 1, "dy": 0, "shoot": {"x": nan, "y": 1}},
            {"seq": 6, "dx": 1, "dy": 0, "shoot": "up"},
            {"seq": 6, "dx": 1, "dy": 0, "shoot": {"x": 1}},
            None,
        ]
        for bad in bad_inputs:
            r = w.input("a", bad)
            self.assertFalse(r.accepted, repr(bad))
            self.assertIsInstance(r.reason, str)
        self.assertEqual(me(w, "a")["ackSeq"], 5, "rejected inputs change nothing")
        w.tick()
        self.assertEqual(me(w, "a")["x"], 110, "the earlier accepted intent still applies")
        self.assertFalse(w.input("ghost", {"seq": 1, "dx": 0, "dy": 0}).accepted)
        self.assertTrue(w.input("a", {"seq": 6}).accepted, "missing dx/dy mean no movement")
        w.tick()
        self.assertEqual(me(w, "a")["x"], 110)

    def test_integer_valued_float_seq_and_null_fields_are_accepted(self):
        w = world()
        w.join("a", "a", 100, 100)
        self.assertTrue(w.input("a", {"seq": 1.0, "dx": None, "dy": None, "shoot": None}).accepted)
        self.assertEqual(me(w, "a")["ackSeq"], 1)


class WorldShootingTest(unittest.TestCase):
    def test_bullet_travels_25_units_per_tick(self):
        w = world()
        w.join("a", "a", 100, 100)
        w.input("a", {"seq": 1, "dx": 0, "dy": 0, "shoot": {"x": 3, "y": 0}})
        w.tick()
        b = w.snapshot("a")["bullets"][0]
        self.assertEqual([b["owner"], b["x"], b["y"]], ["a", 125, 100])
        w.tick()
        self.assertEqual(w.snapshot("a")["bullets"][0]["x"], 150)
        self.assertEqual(len(w.snapshot("a")["bullets"]), 1)

    def test_aim_is_normalized(self):
        w = world()
        w.join("a", "a", 100, 100)
        w.input("a", {"seq": 1, "shoot": {"x": 1, "y": 1}})
        w.tick()
        b = w.snapshot("a")["bullets"][0]
        self.assertTrue(near(math.hypot(b["x"] - 100, b["y"] - 100), 25))

    def test_shot_fires_once_and_cooldown_blocks_rapid_fire(self):
        w = world()
        w.join("a", "a", 100, 500)

        def count():
            return len(w.snapshot("a")["bullets"])

        w.input("a", {"seq": 1, "shoot": {"x": 1, "y": 0}})
        w.tick()
        w.tick()
        self.assertEqual(count(), 1, "one shot per input")
        seq = 2
        for _ in range(3, 6):
            w.input("a", {"seq": seq, "shoot": {"x": 1, "y": 0}})
            seq += 1
            w.tick()
        self.assertEqual(count(), 1, "ticks 3-5 are inside the cooldown that began on tick 1")
        w.input("a", {"seq": seq, "shoot": {"x": 1, "y": 0}})
        w.tick()  # tick 6: 6 - 1 >= 5
        self.assertEqual(count(), 2)

    def test_bullets_expire_at_the_edge_and_after_40_ticks(self):
        w = world()
        w.join("a", "a", 900, 500)
        w.input("a", {"seq": 1, "shoot": {"x": 1, "y": 0}})
        for _ in range(4):
            w.tick()
        self.assertEqual(len(w.snapshot("a")["bullets"]), 1)
        w.tick()
        self.assertEqual(len(w.snapshot("a")["bullets"]), 0, "left the world at x > 1000")

        big = world(width=5000, height=5000)
        big.join("a", "a", 100, 100)
        big.input("a", {"seq": 1, "shoot": {"x": 1, "y": 0}})
        for _ in range(39):
            big.tick()
        self.assertEqual(len(big.state()["bullets"]), 1, "alive after 39 ticks")
        big.tick()
        self.assertEqual(len(big.state()["bullets"]), 0, "gone after 40")

    def test_absent_shooters_do_not_fire(self):
        w = world()
        w.join("a", "a", 100, 100)
        w.input("a", {"seq": 1, "shoot": {"x": 1, "y": 0}})
        w.leave("a")
        w.tick()
        self.assertEqual(len(w.state()["bullets"]), 0)


def duel():
    w = world()
    w.join("shooter", "shooter", 100, 100)
    w.join("target", "target", 160, 100)
    return w


def hp(w, id):
    for p in w.snapshot("shooter")["players"]:
        if p["id"] == id:
            return p["hp"]
    return None


def fight(w, shots=4):
    # shoot every tick; the 5 tick cooldown spaces the bullets
    seq = 1
    for _ in range(shots * 5 + 6):
        w.input("shooter", {"seq": seq, "shoot": {"x": 1, "y": 0}})
        seq += 1
        w.tick()


class WorldCombatTest(unittest.TestCase):
    def test_bullet_hits_along_its_path_segment(self):
        w = duel()
        w.input("shooter", {"seq": 1, "shoot": {"x": 1, "y": 0}})
        w.tick()  # bullet 100 -> 125
        self.assertEqual(hp(w, "target"), 100)
        w.tick()  # 125 -> 150, closest approach to x=160 is 10 away
        self.assertEqual(hp(w, "target"), 75)
        self.assertEqual(len(w.snapshot("shooter")["bullets"]), 0, "the bullet is consumed")

        tunnel = world()
        tunnel.join("s", "s", 100, 100)
        tunnel.join("t", "t", 137, 100)
        tunnel.input("s", {"seq": 1, "shoot": {"x": 1, "y": 0}})
        tunnel.tick()  # 100 -> 125: 12 away from 137
        self.assertEqual(tunnel.snapshot("s")["players"][0]["hp"], 75,
                         "the first segment already passes within 15 of x=137")

    def test_fast_bullet_does_not_tunnel(self):
        w = world(tick_ms=400)  # bullets travel 200 units per tick
        w.join("s", "s", 100, 100)
        w.join("t", "t", 250, 100)
        w.input("s", {"seq": 1, "shoot": {"x": 1, "y": 0}})
        w.tick()
        self.assertEqual(w.snapshot("s")["players"][0]["hp"], 75)

    def test_near_misses_and_own_bullets_do_nothing(self):
        w = world()
        w.join("s", "s", 100, 100)
        w.join("t", "t", 200, 140)
        w.input("s", {"seq": 1, "shoot": {"x": 1, "y": 0}})
        for _ in range(12):
            w.tick()
        self.assertEqual(w.snapshot("s")["players"][0]["hp"], 100)
        self.assertEqual(me(w, "s")["hp"], 100)

    def test_only_the_nearest_player_along_the_path_is_hit(self):
        w = world()
        w.join("s", "s", 100, 100)
        w.join("far", "far", 150, 100)
        w.join("close", "close", 130, 100)
        w.input("s", {"seq": 1, "shoot": {"x": 1, "y": 0}})
        w.tick()
        w.tick()
        players = {p["id"]: p["hp"] for p in w.snapshot("s")["players"]}
        self.assertEqual(players, {"far": 100, "close": 75})

    def test_four_hits_kill(self):
        w = duel()
        fight(w, 4)
        target = next(p for p in w.snapshot("shooter")["players"] if p["id"] == "target")
        self.assertEqual([target["hp"], target["alive"]], [0, False])
        self.assertEqual(me(w, "shooter")["score"], 1)
        self.assertEqual(w.snapshot("shooter")["leaderboard"][0]["name"], "shooter")
        self.assertEqual(w.snapshot("target")["you"]["score"], 0)

    def test_dead_players_do_not_move_or_shoot_and_respawn_later(self):
        w = duel()
        fight(w, 4)
        w.input("target", {"seq": 1, "dx": 1, "dy": 0, "shoot": {"x": -1, "y": 0}})
        before = pos(w, "target")
        w.tick()
        self.assertEqual(pos(w, "target"), before)
        self.assertEqual([b for b in w.state()["bullets"] if b["owner"] == "target"], [])
        self.assertFalse(me(w, "target")["alive"])
        for _ in range(50):
            w.tick()
        back = me(w, "target")
        self.assertTrue(back["alive"])
        self.assertEqual(back["hp"], 100)

    def test_respawn_happens_exactly_respawn_ticks_after_death(self):
        w = world(seed=3)
        w.join("s", "s", 100, 100)
        w.join("t", "t", 160, 100)
        seq = 1
        death_tick = None
        for _ in range(80):
            if death_tick is not None:
                break
            w.input("s", {"seq": seq, "shoot": {"x": 1, "y": 0}})
            seq += 1
            w.tick()
            if not w.snapshot("t")["you"]["alive"]:
                death_tick = w.snapshot("t")["tick"]
        self.assertTrue(death_tick)
        for i in range(m.RESPAWN_TICKS - 1):
            w.tick()
            self.assertFalse(w.snapshot("t")["you"]["alive"], f"still dead at +{i + 1}")
        w.tick()
        t = w.snapshot("t")["you"]
        self.assertTrue(t["alive"])
        self.assertTrue(50 <= t["x"] < 950 and 50 <= t["y"] < 950)

    def test_leaderboard_sorted_by_score_then_name_limited_to_five(self):
        w = world()
        for i, name in enumerate(["zed", "amy", "bob", "cat", "dan", "eve", "fay"]):
            w.join(f"p{i}", name, 100 + i * 100, 900)
        board = w.snapshot("p0")["leaderboard"]
        self.assertEqual([e["name"] for e in board], ["amy", "bob", "cat", "dan", "eve"])
        self.assertEqual(len(board), 5)

    def test_leaderboard_puts_higher_scores_first(self):
        w = duel()
        fight(w, 4)
        board = w.snapshot("target")["leaderboard"]
        self.assertEqual(board, [{"name": "shooter", "score": 1}, {"name": "target", "score": 0}])


class WorldInterestTest(unittest.TestCase):
    def test_only_entities_inside_the_view_radius(self):
        w = world()
        w.join("me", "me", 500, 500)
        w.join("close", "close", 799, 500)  # 299 away
        w.join("edge", "edge", 800, 500)  # exactly 300: visible
        w.join("far", "far", 801, 500)  # 301
        w.join("diag", "diag", 700, 700)  # 282.8
        w.join("diagfar", "diagfar", 715, 715)  # 304: Euclidean, not per axis
        self.assertEqual([p["id"] for p in w.snapshot("me")["players"]], ["close", "edge", "diag"])
        self.assertEqual([p["id"] for p in w.snapshot("far")["players"]], ["close", "edge", "diag", "diagfar"])

    def test_bullets_outside_the_view_radius_are_hidden(self):
        w = world()
        w.join("a", "a", 100, 500)
        w.join("b", "b", 100, 100)
        w.input("a", {"seq": 1, "shoot": {"x": 1, "y": 0}})
        w.tick()
        self.assertEqual(len(w.snapshot("a")["bullets"]), 1)
        self.assertEqual(len(w.snapshot("b")["bullets"]), 0, "b is 400 units away from the bullet")
        self.assertFalse(any(p["id"] == "a" for p in w.snapshot("a")["players"]))

    def test_far_players_are_completely_absent(self):
        w = world()
        w.join("a", "a", 100, 100)
        w.join("b", "b", 900, 900)
        text = json.dumps(w.snapshot("a"), separators=(",", ":"))
        self.assertNotIn('"id":"b"', text)
        self.assertIn('"name":"b"', text, "only the leaderboard (public information) mentions b")
        self.assertEqual(w.snapshot("a")["players"], [])


def scripted(seed):
    w = world(seed=seed)
    script = m.Rng(999)
    for i in range(5):
        w.join(f"p{i}", f"p{i}")
    seqs = {}
    for _ in range(300):
        for i in range(5):
            if script.next() < 0.4:
                continue
            id = f"p{i}"
            seqs[id] = seqs.get(id, 0) + 1
            msg = {"seq": seqs[id], "dx": script.next() * 2 - 1, "dy": script.next() * 2 - 1}
            if script.next() < 0.3:
                msg["shoot"] = {"x": script.next() - 0.5, "y": script.next() - 0.5}
            w.input(id, msg)
        w.tick()
    return w


class WorldDeterminismTest(unittest.TestCase):
    def test_same_seed_and_inputs_give_the_same_world(self):
        self.assertEqual(scripted(42).state(), scripted(42).state())
        self.assertNotEqual(scripted(42).state(), scripted(43).state())

    def test_the_simulation_does_something_over_300_ticks(self):
        state = scripted(42).state()
        self.assertEqual(state["tick"], 300)
        self.assertTrue(any(p["score"] > 0 or p["hp"] < 100 for p in state["players"]), "someone should be hit")

    def test_state_is_a_copy(self):
        w = world()
        w.join("a", "a", 100, 100)
        w.state()["players"][0]["x"] = 5
        self.assertEqual(me(w, "a")["x"], 100)

    def test_leavers_stop_being_simulated_but_bullets_keep_flying(self):
        w = world()
        w.join("a", "a", 100, 500)
        w.join("b", "b", 100, 450)
        w.input("a", {"seq": 1, "shoot": {"x": 1, "y": 0}})
        w.tick()
        w.leave("a")
        w.tick()
        self.assertEqual(len(w.snapshot("b")["bullets"]), 1)
        with self.assertRaises(Exception):
            w.snapshot("a")


# ------------------------------------------------------------------ TCP server


class Client:
    """A raw socket client with a reader thread collecting parsed messages."""

    def __init__(self, port):
        self.sock = socket.create_connection(("127.0.0.1", port), timeout=2)
        self.messages = []
        self.closed = False
        self.id = None
        self.welcome = None
        self._lock = threading.Lock()
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        buffer = b""
        try:
            while True:
                data = self.sock.recv(65536)
                if not data:
                    break
                buffer += data
                while b"\n" in buffer:
                    line, buffer = buffer.split(b"\n", 1)
                    with self._lock:
                        self.messages.append(json.loads(line))
        except (OSError, ValueError):
            pass
        self.closed = True

    def write(self, data):
        self.sock.sendall(data if isinstance(data, bytes) else data.encode())

    def send(self, obj):
        self.write(json.dumps(obj) + "\n")

    def snapshot_messages(self):
        with self._lock:
            return list(self.messages)

    def until(self, pred, timeout=1.5):
        deadline = time.monotonic() + timeout
        while True:
            for msg in self.snapshot_messages():
                if pred(msg):
                    return msg
            if time.monotonic() > deadline:
                raise AssertionError(f"timeout; got {self.snapshot_messages()!r}")
            time.sleep(0.002)

    def close(self):
        # shutdown first: close() alone does not send a FIN while the reader thread is blocked in recv()
        try:
            self.sock.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass
        try:
            self.sock.close()
        except OSError:
            pass


def wait_for(cond, timeout=1.5):
    deadline = time.monotonic() + timeout
    while not cond():
        if time.monotonic() > deadline:
            raise AssertionError("condition not met in time")
        time.sleep(0.002)


class ServerTestCase(unittest.TestCase):
    def start_server(self, **options):
        server = m.GameServer(**{"tick_ms": 50, "seed": 1, **options})
        self.addCleanup(server.close)
        port = server.listen(0)
        return server, port

    def connect(self, port):
        c = Client(port)
        self.addCleanup(c.close)
        return c

    def joined(self, port, name):
        c = self.connect(port)
        c.send({"type": "join", "name": name})
        c.welcome = c.until(lambda msg: msg["type"] == "welcome")
        c.id = c.welcome["id"]
        return c

    def has_ack(self, server, client, seq):
        return lambda: server.world.snapshot(client.id)["you"]["ackSeq"] == seq


class ServerTest(ServerTestCase):
    def test_join_gets_a_welcome_with_sequential_ids(self):
        _, port = self.start_server(width=800, height=600)
        a = self.joined(port, "ann")
        b = self.joined(port, "bob")
        self.assertEqual(a.welcome, {"type": "welcome", "id": "p1", "tickMs": 50, "width": 800, "height": 600})
        self.assertEqual(b.id, "p2")

    def test_snapshots_on_every_tick_with_ack_seq_and_position(self):
        server, port = self.start_server()
        a = self.joined(port, "ann")
        start = server.world.snapshot(a.id)["you"]
        a.send({"type": "input", "seq": 1, "dx": 1, "dy": 0})
        wait_for(self.has_ack(server, a, 1))
        server.tick()
        snap = a.until(lambda msg: msg["type"] == "snapshot")
        self.assertEqual(snap["tick"], 1)
        self.assertEqual(snap["you"]["ackSeq"], 1)
        self.assertEqual(snap["you"]["x"], min(1000, start["x"] + 10))
        server.tick()
        a.until(lambda msg: msg["type"] == "snapshot" and msg["tick"] == 2)

    def test_players_see_each_other_only_when_close(self):
        server, port = self.start_server()
        a = self.joined(port, "ann")
        b = self.joined(port, "bob")
        server.world.leave(a.id)
        server.world.leave(b.id)
        server.world.join(a.id, "ann", 100, 100)
        server.world.join(b.id, "bob", 200, 100)
        server.tick()
        seen = a.until(lambda msg: msg["type"] == "snapshot")
        self.assertEqual([p["name"] for p in seen["players"]], ["bob"])
        server.world.leave(b.id)
        server.world.join(b.id, "bob", 900, 900)
        server.tick()
        later = a.until(lambda msg: msg["type"] == "snapshot" and msg["tick"] == 2)
        self.assertEqual(later["players"], [])

    def test_a_disconnect_removes_the_player(self):
        server, port = self.start_server()
        a = self.joined(port, "ann")
        a.close()

        def gone():
            try:
                server.world.snapshot(a.id)
                return False
            except Exception:
                return True

        wait_for(gone)
        server.tick()

    def test_shooting_over_the_wire_hits_the_other_player(self):
        server, port = self.start_server()
        a = self.joined(port, "ann")
        b = self.joined(port, "bob")
        for c, x in ((a, 100), (b, 160)):
            server.world.leave(c.id)
            server.world.join(c.id, "ann" if c is a else "bob", x, 500)
        a.send({"type": "input", "seq": 1, "shoot": {"x": 1, "y": 0}})
        wait_for(self.has_ack(server, a, 1))
        server.tick()
        server.tick()
        snap = b.until(lambda msg: msg["type"] == "snapshot" and msg["tick"] == 2)
        self.assertEqual(snap["you"]["hp"], 75)

    def test_protocol_errors_are_reported_and_the_connection_stays_usable(self):
        server, port = self.start_server()
        c = self.connect(port)

        def error(pattern):
            return lambda msg: msg["type"] == "error" and re.search(pattern, msg["message"], re.I)

        c.write("this is not json\n")
        c.until(error("JSON"))
        c.send({"type": "input", "seq": 1, "dx": 1, "dy": 0})
        c.until(error("join"))
        c.send({"type": "dance"})
        c.until(error("unknown"))
        c.send({"type": "join", "name": "bad name!"})
        c.until(error("name"))
        c.send({"type": "join", "name": "x" * 17})
        c.send(None)
        c.send({"type": "join", "name": "ok_name-1"})
        c.until(lambda msg: msg["type"] == "welcome")
        c.send({"type": "join", "name": "again"})
        c.until(error("already"))
        c.send({"type": "input", "seq": 1, "dx": "fast", "dy": 0})
        c.until(error("rejected"))
        c.send({"type": "input", "seq": 1, "dx": 1, "dy": 0})
        wait_for(lambda: server.world.snapshot("p1")["you"]["ackSeq"] == 1)
        server.tick()
        snap = c.until(lambda msg: msg["type"] == "snapshot")
        self.assertEqual(snap["you"]["ackSeq"], 1)
        errors = [msg for msg in c.snapshot_messages() if msg["type"] == "error"]
        self.assertEqual(len(errors), 8, "the too-long name and the null message were answered too")

    def test_lines_split_across_chunks_and_several_lines_per_chunk(self):
        server, port = self.start_server()
        c = self.connect(port)
        line = json.dumps({"type": "join", "name": "ann"}) + "\n"
        c.write(line[:7])
        time.sleep(0.02)
        c.write(line[7:])
        c.until(lambda msg: msg["type"] == "welcome")
        c.write("".join(json.dumps({"type": "input", "seq": s, "dx": 0, "dy": 0}) + "\n" for s in (1, 2, 3)))
        wait_for(lambda: server.world.snapshot("p1")["you"]["ackSeq"] == 3)
        server.tick()
        self.assertEqual(c.until(lambda msg: msg["type"] == "snapshot")["you"]["ackSeq"], 3)

    def test_multibyte_characters_split_across_chunks(self):
        _, port = self.start_server()
        c = self.connect(port)
        data = (json.dumps({"type": "dance", "note": "h\u00e9llo"}, ensure_ascii=False) + "\n").encode()
        cut = data.index("\u00e9".encode()) + 1
        c.write(data[:cut])
        time.sleep(0.02)
        c.write(data[cut:])
        c.until(lambda msg: msg["type"] == "error" and "unknown" in msg["message"])

    def test_an_oversized_line_closes_the_connection(self):
        _, port = self.start_server()
        c = self.connect(port)
        c.write("x" * 10_000)
        wait_for(lambda: c.closed)
        self.assertTrue(c.closed)

    def test_unjoined_connections_receive_no_snapshots(self):
        server, port = self.start_server()
        lurker = self.connect(port)
        a = self.joined(port, "ann")
        server.tick()
        a.until(lambda msg: msg["type"] == "snapshot")
        time.sleep(0.05)
        self.assertEqual(lurker.snapshot_messages(), [])

    def test_start_ticks_on_a_timer_and_stop_halts_it(self):
        server, port = self.start_server(tick_ms=20)
        a = self.joined(port, "ann")
        server.start()
        a.until(lambda msg: msg["type"] == "snapshot" and msg["tick"] >= 3)
        server.stop()
        time.sleep(0.06)
        count = len(a.snapshot_messages())
        time.sleep(0.05)
        self.assertEqual(len(a.snapshot_messages()), count)

    def test_close_closes_connections_and_stops_the_timer(self):
        server, port = self.start_server(tick_ms=20)
        a = self.joined(port, "ann")
        server.start()
        server.close()
        wait_for(lambda: a.closed)
        with self.assertRaises(OSError):
            socket.create_connection(("127.0.0.1", port), timeout=0.5).close()


if __name__ == "__main__":
    unittest.main()
