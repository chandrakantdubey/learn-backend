"""Reverse proxy and load balancer. Implement create_proxy; see ../README.md."""

import time
from dataclasses import dataclass
from typing import Callable


@dataclass(frozen=True)
class BackendStatus:
    target: str
    healthy: bool
    failures: int
    ejected_until: float | None  # None unless currently ejected


@dataclass
class Proxy:
    handler: type  # BaseHTTPRequestHandler subclass, passed to ThreadingHTTPServer
    pool: object  # has status() -> list[BackendStatus], in target order


def _default_now() -> float:
    return time.time() * 1000


def create_proxy(
    targets,
    *,
    now: Callable[[], float] = _default_now,
    failure_threshold: int = 3,
    cooldown_ms: float = 10_000,
    timeout_ms: float = 5000,
    max_retries: int = 1,
    trust_forwarded: bool = False,
) -> Proxy:
    raise NotImplementedError("TODO: create_proxy")
