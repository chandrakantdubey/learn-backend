"""Authoritative multiplayer game server: reference solution."""

from __future__ import annotations

import copy
import json
import math
import re
import socket
import socketserver
import threading
from dataclasses import dataclass
from typing import Any, Optional

PLAYER_SPEED = 200
PLAYER_RADIUS = 15
BULLET_SPEED = 500
BULLET_TTL_TICKS = 40
BULLET_DAMAGE = 25
MAX_HP = 100
SHOT_COOLDOWN_TICKS = 5
RESPAWN_TICKS = 40
VIEW_RADIUS = 300

MAX_LINE_BYTES = 4096
NAME_PATTERN = re.compile(r"[A-Za-z0-9_-]{1,16}")


class Rng:
    """mulberry32. `next()` is in [0, 1); `int(n)` is floor(next() * n)."""

    def __init__(self, seed: int):
        self._a = seed & 0xFFFFFFFF

    def next(self) -> float:
        self._a = (self._a + 0x6D2B79F5) & 0xFFFFFFFF
        a = self._a
        t = ((a ^ (a >> 15)) * (1 | a)) & 0xFFFFFFFF
        t = ((t + (((t ^ (t >> 7)) * (61 | t)) & 0xFFFFFFFF)) & 0xFFFFFFFF) ^ t
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296

    def int(self, n: int) -> int:
        return math.floor(self.next() * n)


@dataclass
class InputResult:
    accepted: bool
    reason: Optional[str] = None


def _is_number(v: Any) -> bool:
    if isinstance(v, bool) or not isinstance(v, (int, float)):
        return False
    try:
        return math.isfinite(v)
    except OverflowError:
        return False


def _is_integer(v: Any) -> bool:
    if isinstance(v, bool):
        return False
    if isinstance(v, int):
        return True
    return isinstance(v, float) and math.isfinite(v) and v.is_integer()


def _clamp(v: float, lo: float, hi: float) -> float:
    return min(hi, max(lo, v))


def _name_key(entry: dict) -> tuple:
    name = entry["name"]
    return (-entry["score"], name.casefold(), name.swapcase())


class World:
    def __init__(self, width: int = 1000, height: int = 1000, seed: int = 1, tick_ms: int = 50):
        self.width = width
        self.height = height
        self._rng = Rng(seed)
        self._players: dict[str, dict] = {}
        self._bullets: list[dict] = []
        self._tick = 0
        self._next_bullet_id = 1
        step = tick_ms / 1000
        self._speed = PLAYER_SPEED * step
        self._bullet_step = BULLET_SPEED * step

    def _random_spawn(self) -> tuple[int, int]:
        x = 50 + self._rng.int(self.width - 100)
        y = 50 + self._rng.int(self.height - 100)
        return x, y

    def join(self, id: str, name: str, x: Optional[float] = None, y: Optional[float] = None) -> None:
        if id in self._players:
            raise ValueError(f"player {id} already joined")
        if x is None or y is None:
            x, y = self._random_spawn()
        self._players[id] = {
            "id": id, "name": name, "x": x, "y": y, "hp": MAX_HP, "score": 0, "alive": True,
            "ackSeq": 0, "move": {"dx": 0, "dy": 0}, "shot": None,
            "lastShotTick": -math.inf, "respawnTick": 0,
        }

    def leave(self, id: str) -> None:
        self._players.pop(id, None)

    def input(self, id: str, message: Any) -> InputResult:
        p = self._players.get(id)
        if p is None:
            return InputResult(False, "unknown player")
        msg = message if isinstance(message, dict) else {}
        seq = msg.get("seq")
        if not _is_integer(seq) or seq <= p["ackSeq"]:
            return InputResult(False, "stale or invalid seq")
        dx = msg.get("dx")
        dy = msg.get("dy")
        dx = 0 if dx is None else dx
        dy = 0 if dy is None else dy
        if not _is_number(dx) or not _is_number(dy):
            return InputResult(False, "invalid movement vector")
        aim = None
        shoot = msg.get("shoot")
        if shoot is not None:
            if not isinstance(shoot, dict) or not _is_number(shoot.get("x")) or not _is_number(shoot.get("y")) \
                    or (shoot["x"] == 0 and shoot["y"] == 0):
                return InputResult(False, "invalid aim vector")
            length = math.hypot(shoot["x"], shoot["y"])
            aim = (shoot["x"] / length, shoot["y"] / length)
        length = math.hypot(dx, dy)
        p["move"] = {"dx": dx / length, "dy": dy / length} if length > 1 else {"dx": dx, "dy": dy}
        if aim:
            p["shot"] = aim
        p["ackSeq"] = int(seq)
        return InputResult(True)

    def tick(self) -> int:
        self._tick += 1
        tick = self._tick
        players = list(self._players.values())
        for p in players:
            if not p["alive"] and tick >= p["respawnTick"]:
                p["x"], p["y"] = self._random_spawn()
                p["hp"] = MAX_HP
                p["alive"] = True
        for p in players:
            if not p["alive"]:
                continue
            p["x"] = _clamp(p["x"] + p["move"]["dx"] * self._speed, 0, self.width)
            p["y"] = _clamp(p["y"] + p["move"]["dy"] * self._speed, 0, self.height)
        for p in players:
            aim = p["shot"]
            p["shot"] = None
            if not p["alive"] or aim is None or tick - p["lastShotTick"] < SHOT_COOLDOWN_TICKS:
                continue
            p["lastShotTick"] = tick
            self._bullets.append({
                "id": self._next_bullet_id, "owner": p["id"], "x": p["x"], "y": p["y"],
                "vx": aim[0] * self._bullet_step, "vy": aim[1] * self._bullet_step, "age": 0,
            })
            self._next_bullet_id += 1
        survivors = []
        for b in self._bullets:
            fx, fy = b["x"], b["y"]
            b["x"] += b["vx"]
            b["y"] += b["vy"]
            b["age"] += 1
            target = None
            target_t = math.inf
            for p in players:
                if not p["alive"] or p["id"] == b["owner"]:
                    continue
                t, d = self._closest_approach(fx, fy, b["x"], b["y"], p["x"], p["y"])
                if d <= PLAYER_RADIUS and t < target_t:
                    target, target_t = p, t
            if target is not None:
                target["hp"] -= BULLET_DAMAGE
                if target["hp"] <= 0:
                    target["hp"] = 0
                    target["alive"] = False
                    target["respawnTick"] = tick + RESPAWN_TICKS
                    target["move"] = {"dx": 0, "dy": 0}
                    owner = self._players.get(b["owner"])
                    if owner is not None:
                        owner["score"] += 1
                continue
            if b["x"] < 0 or b["x"] > self.width or b["y"] < 0 or b["y"] > self.height \
                    or b["age"] >= BULLET_TTL_TICKS:
                continue
            survivors.append(b)
        self._bullets = survivors
        return tick

    @staticmethod
    def _closest_approach(ax: float, ay: float, bx: float, by: float, cx: float, cy: float) -> tuple[float, float]:
        dx, dy = bx - ax, by - ay
        len2 = dx * dx + dy * dy
        t = 0.0 if len2 == 0 else _clamp(((cx - ax) * dx + (cy - ay) * dy) / len2, 0, 1)
        return t, math.hypot(ax + dx * t - cx, ay + dy * t - cy)

    def snapshot(self, id: str) -> dict:
        me = self._players.get(id)
        if me is None:
            raise KeyError(f"unknown player {id}")

        def near(o: dict) -> bool:
            return math.hypot(me["x"] - o["x"], me["y"] - o["y"]) <= VIEW_RADIUS

        board = sorted(({"name": p["name"], "score": p["score"]} for p in self._players.values()), key=_name_key)
        return {
            "tick": self._tick,
            "you": {k: me[k] for k in ("id", "name", "x", "y", "hp", "score", "alive", "ackSeq")},
            "players": [
                {k: p[k] for k in ("id", "name", "x", "y", "hp", "alive")}
                for p in self._players.values() if p["id"] != id and near(p)
            ],
            "bullets": [
                {"id": b["id"], "owner": b["owner"], "x": b["x"], "y": b["y"]}
                for b in self._bullets if near(b)
            ],
            "leaderboard": board[:5],
        }

    def state(self) -> dict:
        players = []
        for p in self._players.values():
            q = copy.deepcopy(p)
            if q["shot"] is not None:
                q["shot"] = {"x": q["shot"][0], "y": q["shot"][1]}
            if not math.isfinite(q["lastShotTick"]):
                q["lastShotTick"] = None
            players.append(q)
        return {"tick": self._tick, "players": players, "bullets": copy.deepcopy(self._bullets)}


class _Client:
    def __init__(self, sock: socket.socket, id: str):
        self.sock = sock
        self.id = id
        self.player: Optional[str] = None
        self.send_lock = threading.Lock()


class GameServer:
    def __init__(self, tick_ms: int = 50, seed: int = 1, width: int = 1000, height: int = 1000):
        self.tick_ms = tick_ms
        self.width = width
        self.height = height
        self.world = World(width=width, height=height, seed=seed, tick_ms=tick_ms)
        self._lock = threading.RLock()
        self._clients: list[_Client] = []
        self._next_id = 1
        self._stop = threading.Event()
        self._timer: Optional[threading.Thread] = None
        self._server: Optional[socketserver.ThreadingTCPServer] = None

    # -- sending -------------------------------------------------------
    @staticmethod
    def _send(client: _Client, obj: dict) -> None:
        data = (_dumps(obj) + "\n").encode()
        try:
            with client.send_lock:
                client.sock.sendall(data)
        except OSError:
            pass

    # -- protocol ------------------------------------------------------
    def _handle(self, client: _Client, line: str) -> None:
        try:
            msg = json.loads(line)
        except ValueError:
            return self._send(client, {"type": "error", "message": "invalid JSON"})
        if isinstance(msg, list):
            return self._send(client, {"type": "error", "message": "unknown message type"})
        if not isinstance(msg, dict):
            return self._send(client, {"type": "error", "message": "expected a JSON object"})
        kind = msg.get("type")
        with self._lock:
            if kind == "join":
                if client.player:
                    return self._send(client, {"type": "error", "message": "already joined"})
                name = msg.get("name")
                if not isinstance(name, str) or not NAME_PATTERN.fullmatch(name):
                    return self._send(client, {"type": "error", "message": "name must be 1-16 characters: letters, digits, _ or -"})
                client.player = client.id
                self.world.join(client.id, name)
                return self._send(client, {"type": "welcome", "id": client.id, "tickMs": self.tick_ms,
                                           "width": self.width, "height": self.height})
            if kind == "input":
                if not client.player:
                    return self._send(client, {"type": "error", "message": "join first"})
                result = self.world.input(client.player, msg)
                if not result.accepted:
                    self._send(client, {"type": "error", "message": f"input rejected: {result.reason}"})
                return None
        return self._send(client, {"type": "error", "message": "unknown message type"})

    def _serve(self, sock: socket.socket) -> None:
        with self._lock:
            client = _Client(sock, f"p{self._next_id}")
            self._next_id += 1
            self._clients.append(client)
        buffer = b""
        try:
            while True:
                chunk = sock.recv(65536)
                if not chunk:
                    break
                buffer += chunk
                while True:
                    nl = buffer.find(b"\n")
                    if nl == -1:
                        break
                    line = buffer[:nl].decode("utf-8", "replace").strip()
                    buffer = buffer[nl + 1:]
                    if line:
                        self._handle(client, line)
                if len(buffer) > MAX_LINE_BYTES:
                    break
        except OSError:
            pass
        finally:
            with self._lock:
                if client in self._clients:
                    self._clients.remove(client)
                    if client.player:
                        self.world.leave(client.player)
            try:
                sock.close()
            except OSError:
                pass

    # -- public --------------------------------------------------------
    def tick(self) -> int:
        with self._lock:
            n = self.world.tick()
            for client in list(self._clients):
                if client.player:
                    self._send(client, {"type": "snapshot", **self.world.snapshot(client.player)})
            return n

    def start(self) -> None:
        if self._timer is not None:
            return
        self._stop.clear()

        def run() -> None:
            while not self._stop.wait(self.tick_ms / 1000):
                self.tick()

        self._timer = threading.Thread(target=run, daemon=True)
        self._timer.start()

    def stop(self) -> None:
        timer, self._timer = self._timer, None
        self._stop.set()
        if timer is not None and timer is not threading.current_thread():
            timer.join(2)

    def listen(self, port: int = 0) -> int:
        game = self

        class Handler(socketserver.BaseRequestHandler):
            def handle(self) -> None:
                game._serve(self.request)

        class Server(socketserver.ThreadingTCPServer):
            allow_reuse_address = True
            daemon_threads = True

        self._server = Server(("127.0.0.1", port), Handler)
        threading.Thread(target=self._server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True).start()
        return self._server.server_address[1]

    def close(self) -> None:
        self.stop()
        if self._server is not None:
            self._server.shutdown()
            self._server.server_close()
            self._server = None
        with self._lock:
            clients = list(self._clients)
        for c in clients:
            try:
                c.sock.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            try:
                c.sock.close()
            except OSError:
                pass


def _dumps(obj: dict) -> str:
    return json.dumps(obj, separators=(",", ":"))
