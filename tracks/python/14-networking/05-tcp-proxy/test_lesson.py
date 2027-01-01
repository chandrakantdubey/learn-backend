import asyncio
import os
import socket
import struct
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

TOTAL = 128 * 1024 * 1024
CHUNK = b"\x07" * 65536


async def wait_for(condition, what):
    """Polls a condition. The cap only matters when a test is about to fail."""
    for _ in range(1000):
        if condition():
            return
        await asyncio.sleep(0.005)
    raise AssertionError(f"timed out waiting for {what}")


async def settle(read):
    """Waits until read() stops changing for 100 ms."""
    last, same = -1, 0
    while same < 5:
        await asyncio.sleep(0.02)
        value = read()
        same = same + 1 if value == last else 0
        last = value
    return last


def reset(writer):
    """Closes a connection with an RST instead of a FIN."""
    sock = writer.get_extra_info("socket")
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))
    writer.transport.abort()


async def gone(reader):
    """Returns once the peer hung up: EOF or a reset."""
    try:
        while await reader.read(65536):
            pass
    except OSError:
        pass


class ProxyTest(unittest.IsolatedAsyncioTestCase):
    async def upstream(self, handler):
        writers = set()

        async def on_connect(reader, writer):
            writers.add(writer)
            try:
                await handler(reader, writer)
            except OSError:
                pass

        server = await asyncio.start_server(on_connect, "127.0.0.1", 0)

        async def cleanup():
            server.close()
            for w in writers:
                w.transport.abort()
            await server.wait_closed()

        self.addAsyncCleanup(cleanup)
        return server.sockets[0].getsockname()[1]

    async def start(self, target_port):
        proxy = await lesson.start_proxy("127.0.0.1", target_port)
        self.addAsyncCleanup(proxy.close)
        return proxy

    async def connect(self, proxy):
        reader, writer = await asyncio.open_connection("127.0.0.1", proxy.port)
        self.addCleanup(lambda: writer.transport.abort())
        return reader, writer

    # ---- forwarding ----

    async def test_forwards_both_ways_and_counts_each_direction(self):
        async def echo(reader, writer):
            data = await reader.read(100)
            writer.write(b"pong:" + data)
            await writer.drain()
            await reader.read()
            writer.close()

        proxy = await self.start(await self.upstream(echo))
        reader, writer = await self.connect(proxy)
        writer.write(b"hello")
        self.assertEqual(await reader.readexactly(10), b"pong:hello")
        self.assertEqual(proxy.stats(), lesson.Stats(active=1, total=1, bytes_up=5, bytes_down=10))
        writer.write_eof()
        self.assertEqual(await reader.read(), b"")
        await wait_for(lambda: proxy.stats().active == 0, "the connection to close")
        self.assertEqual(proxy.stats(), lesson.Stats(active=0, total=1, bytes_up=5, bytes_down=10))

    async def test_binary_data_keeps_its_order(self):
        async def echo(reader, writer):
            while data := await reader.read(4096):
                writer.write(data)
                await writer.drain()
            writer.close()

        proxy = await self.start(await self.upstream(echo))
        reader, writer = await self.connect(proxy)
        payload = bytes((i * 31 + (i >> 8)) & 0xFF for i in range(300_000))
        writer.write(payload)
        await writer.drain()
        writer.write_eof()
        self.assertEqual(await reader.read(), payload)

    # ---- half-close ----

    async def test_client_half_close_reaches_upstream_and_reply_still_flows(self):
        async def handler(reader, writer):
            body = await reader.read()  # returns only at the FIN
            writer.write(b"got:%d" % len(body))
            await writer.drain()
            writer.close()

        proxy = await self.start(await self.upstream(handler))
        reader, writer = await self.connect(proxy)
        writer.write(b"abc")
        writer.write_eof()
        self.assertEqual(await reader.read(), b"got:3")
        await wait_for(lambda: proxy.stats().active == 0, "the connection to close")

    async def test_upstream_half_close_leaves_client_to_upstream_open(self):
        seen = asyncio.get_running_loop().create_future()

        async def handler(reader, writer):
            writer.write(b"hi")
            await writer.drain()
            writer.write_eof()
            seen.set_result(await reader.read())
            writer.close()

        proxy = await self.start(await self.upstream(handler))
        reader, writer = await self.connect(proxy)
        self.assertEqual(await reader.read(), b"hi")  # EOF: the upstream sent a FIN
        self.assertFalse(writer.transport.is_closing())
        writer.write(b"late")
        writer.write(b" data")
        writer.write_eof()
        self.assertEqual(await seen, b"late data")

    # ---- errors ----

    async def test_reset_from_upstream_closes_the_client(self):
        async def handler(reader, writer):
            reset(writer)

        proxy = await self.start(await self.upstream(handler))
        reader, writer = await self.connect(proxy)
        await gone(reader)
        await wait_for(lambda: proxy.stats().active == 0, "the connection to be released")

    async def test_reset_from_client_closes_the_upstream_connection(self):
        got = asyncio.get_running_loop().create_future()
        hung_up = asyncio.get_running_loop().create_future()

        async def handler(reader, writer):
            got.set_result(await reader.read(1))
            await gone(reader)
            hung_up.set_result(True)

        proxy = await self.start(await self.upstream(handler))
        reader, writer = await self.connect(proxy)
        writer.write(b"x")
        await got
        reset(writer)
        await hung_up
        await wait_for(lambda: proxy.stats().active == 0, "the connection to be released")

    async def test_unreachable_target_closes_the_client_and_proxy_keeps_serving(self):
        probe = await asyncio.start_server(lambda r, w: None, "127.0.0.1", 0)
        dead_port = probe.sockets[0].getsockname()[1]
        probe.close()
        await probe.wait_closed()
        proxy = await self.start(dead_port)
        for _ in range(2):
            reader, writer = await self.connect(proxy)
            await gone(reader)
        self.assertEqual(proxy.stats().active, 0)
        self.assertEqual(proxy.stats().total, 0)

    async def test_concurrent_connections_are_independent(self):
        async def upper(reader, writer):
            while data := await reader.read(100):
                writer.write(data.upper())
                await writer.drain()
            writer.close()

        proxy = await self.start(await self.upstream(upper))
        conns = [(w, await self.connect(proxy)) for w in (b"a", b"bb", b"ccc")]
        for word, (reader, writer) in conns:
            writer.write(word)
        for word, (reader, writer) in conns:
            self.assertEqual(await reader.readexactly(len(word)), word.upper())
        self.assertEqual(proxy.stats().active, 3)
        for word, (reader, writer) in conns:
            writer.write_eof()
            self.assertEqual(await reader.read(), b"")
        await wait_for(lambda: proxy.stats().active == 0, "all connections to close")
        self.assertEqual(proxy.stats(), lesson.Stats(active=0, total=3, bytes_up=6, bytes_down=6))

    # ---- backpressure ----

    async def test_backpressure_client_that_does_not_read_stalls_the_sender(self):
        sent = 0

        async def handler(reader, writer):
            nonlocal sent
            while sent < TOTAL:
                writer.write(CHUNK)
                await writer.drain()
                sent += len(CHUNK)
            writer.write_eof()
            await reader.read()
            writer.close()

        proxy = await self.start(await self.upstream(handler))
        reader, writer = await self.connect(proxy)  # never reads for now
        stalled = await settle(lambda: sent)
        self.assertLess(stalled, TOTAL // 2, f"proxy buffered {stalled} bytes instead of applying backpressure")
        self.assertGreater(stalled, 0)
        received = 0
        while data := await reader.read(1 << 20):
            received += len(data)
        self.assertEqual(received, TOTAL)
        self.assertEqual(proxy.stats().bytes_down, TOTAL)
        self.assertEqual(proxy.stats().bytes_up, 0)

    async def test_backpressure_upstream_that_does_not_read_stalls_the_uploader(self):
        loop = asyncio.get_running_loop()
        release = loop.create_future()
        received = loop.create_future()

        async def handler(reader, writer):
            await release  # does not read until released
            total = 0
            while data := await reader.read(1 << 20):
                total += len(data)
            received.set_result(total)
            writer.close()

        proxy = await self.start(await self.upstream(handler))
        reader, writer = await self.connect(proxy)
        sent = 0

        async def upload():
            nonlocal sent
            while sent < TOTAL:
                writer.write(CHUNK)
                await writer.drain()
                sent += len(CHUNK)
            writer.write_eof()

        uploading = asyncio.create_task(upload())
        self.addCleanup(uploading.cancel)
        stalled = await settle(lambda: sent)
        self.assertLess(stalled, TOTAL // 2, f"proxy buffered {stalled} bytes instead of applying backpressure")
        release.set_result(None)
        self.assertEqual(await received, TOTAL)
        await uploading
        self.assertEqual(proxy.stats().bytes_up, TOTAL)

    # ---- shutdown ----

    async def test_close_stops_accepting_and_aborts_open_connections(self):
        hung_up = asyncio.get_running_loop().create_future()

        async def handler(reader, writer):
            writer.write(b"hello")
            await writer.drain()
            await gone(reader)
            hung_up.set_result(True)

        proxy = await self.start(await self.upstream(handler))
        reader, writer = await self.connect(proxy)
        self.assertEqual(await reader.readexactly(5), b"hello")
        port = proxy.port
        await proxy.close()
        await gone(reader)
        await hung_up
        self.assertEqual(proxy.stats().active, 0)
        with self.assertRaises(OSError):
            await asyncio.open_connection("127.0.0.1", port)
        await proxy.close()  # closing twice is harmless


if __name__ == "__main__":
    unittest.main()
