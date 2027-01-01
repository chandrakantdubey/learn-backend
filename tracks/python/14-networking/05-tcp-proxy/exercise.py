import asyncio
from dataclasses import dataclass


@dataclass(frozen=True)
class Stats:
    active: int
    total: int
    bytes_up: int  # client -> target
    bytes_down: int  # target -> client


class Proxy:
    """A running TCP proxy. Create it with start_proxy()."""

    @property
    def port(self) -> int:
        """The port the proxy listens on."""
        raise NotImplementedError("TODO: port")

    def stats(self) -> Stats:
        raise NotImplementedError("TODO: stats")

    async def close(self) -> None:
        """Stop listening, abort every open connection, return when all are closed."""
        raise NotImplementedError("TODO: close")


async def start_proxy(target_host: str, target_port: int, host: str = "127.0.0.1", port: int = 0) -> Proxy:
    raise NotImplementedError("TODO: start_proxy")
