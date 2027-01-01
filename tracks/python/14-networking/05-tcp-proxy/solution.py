import asyncio
from dataclasses import dataclass

CHUNK = 64 * 1024


@dataclass(frozen=True)
class Stats:
    active: int
    total: int
    bytes_up: int  # client -> target
    bytes_down: int  # target -> client


class Proxy:
    def __init__(self, target_host: str, target_port: int):
        self._target = (target_host, target_port)
        self._server: asyncio.Server | None = None
        self._tasks: set[asyncio.Task] = set()
        self._active = 0
        self._total = 0
        self._bytes_up = 0
        self._bytes_down = 0

    @property
    def port(self) -> int:
        return self._server.sockets[0].getsockname()[1]

    def stats(self) -> Stats:
        return Stats(self._active, self._total, self._bytes_up, self._bytes_down)

    async def close(self) -> None:
        if self._server is None:
            return
        self._server.close()
        tasks = list(self._tasks)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await self._server.wait_closed()

    # ---- internals ----

    async def _handle(self, client_reader, client_writer):
        task = asyncio.current_task()
        self._tasks.add(task)
        upstream_writer = None
        ok = False
        try:
            try:
                upstream_reader, upstream_writer = await asyncio.open_connection(*self._target)
            except OSError:
                return
            self._active += 1
            self._total += 1
            up = asyncio.create_task(self._pump(client_reader, upstream_writer, "_bytes_up"))
            down = asyncio.create_task(self._pump(upstream_reader, client_writer, "_bytes_down"))
            try:
                # Returns as soon as one direction fails, or when both finished.
                await asyncio.gather(up, down)
                ok = True
            finally:
                for t in (up, down):
                    t.cancel()
                await asyncio.gather(up, down, return_exceptions=True)
                self._active -= 1
        except (OSError, asyncio.CancelledError):
            pass
        finally:
            for w in (client_writer, upstream_writer):
                if w is None:
                    continue
                if ok:
                    w.close()
                else:
                    w.transport.abort()
            if ok:
                for w in (client_writer, upstream_writer):
                    try:
                        await w.wait_closed()
                    except OSError:
                        pass
            self._tasks.discard(task)

    async def _pump(self, reader, writer, counter: str) -> None:
        while True:
            data = await reader.read(CHUNK)
            if not data:
                break
            setattr(self, counter, getattr(self, counter) + len(data))
            writer.write(data)
            # drain() blocks while the destination's buffer is above its high-water
            # mark. While we are blocked here we do not read: that is the backpressure.
            await writer.drain()
        # FIN from this side becomes a FIN to the other; the other direction stays open.
        if writer.can_write_eof():
            writer.write_eof()


async def start_proxy(target_host: str, target_port: int, host: str = "127.0.0.1", port: int = 0) -> Proxy:
    proxy = Proxy(target_host, target_port)
    proxy._server = await asyncio.start_server(proxy._handle, host, port)
    return proxy
