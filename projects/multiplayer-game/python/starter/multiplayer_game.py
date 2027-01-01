"""Authoritative multiplayer game server: starter. Replace every TODO."""

from __future__ import annotations

import re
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
        raise NotImplementedError("TODO: Rng")

    def next(self) -> float:
        raise NotImplementedError("TODO: Rng.next")

    def int(self, n: int) -> int:
        raise NotImplementedError("TODO: Rng.int")


@dataclass
class InputResult:
    accepted: bool
    reason: Optional[str] = None


class World:
    def __init__(self, width: int = 1000, height: int = 1000, seed: int = 1, tick_ms: int = 50):
        raise NotImplementedError("TODO: World")

    def join(self, id: str, name: str, x: Optional[float] = None, y: Optional[float] = None) -> None:
        raise NotImplementedError("TODO: World.join")

    def leave(self, id: str) -> None:
        raise NotImplementedError("TODO: World.leave")

    def input(self, id: str, message: Any) -> InputResult:
        raise NotImplementedError("TODO: World.input")

    def tick(self) -> int:
        raise NotImplementedError("TODO: World.tick")

    def snapshot(self, id: str) -> dict:
        raise NotImplementedError("TODO: World.snapshot")

    def state(self) -> dict:
        raise NotImplementedError("TODO: World.state")


class GameServer:
    def __init__(self, tick_ms: int = 50, seed: int = 1, width: int = 1000, height: int = 1000):
        raise NotImplementedError("TODO: GameServer")

    def listen(self, port: int = 0) -> int:
        raise NotImplementedError("TODO: GameServer.listen")

    def tick(self) -> int:
        raise NotImplementedError("TODO: GameServer.tick")

    def start(self) -> None:
        raise NotImplementedError("TODO: GameServer.start")

    def stop(self) -> None:
        raise NotImplementedError("TODO: GameServer.stop")

    def close(self) -> None:
        raise NotImplementedError("TODO: GameServer.close")
