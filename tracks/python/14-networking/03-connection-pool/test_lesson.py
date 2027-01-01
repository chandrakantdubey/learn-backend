import asyncio
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)


class Conn:
    def __init__(self, id):
        self.id = id

    def __repr__(self):
        return f"Conn({self.id})"


async def flush():
    for _ in range(20):
        await asyncio.sleep(0)


def start(coro):
    return asyncio.ensure_future(coro)


class PoolTest(unittest.IsolatedAsyncioTestCase):
    def make(self, **overrides):
        self.t = 0.0
        self.created = []
        self.destroyed = []
        self.timers = []

        async def create():
            conn = Conn(len(self.created) + 1)
            self.created.append(conn)
            return conn

        async def destroy(conn):
            self.destroyed.append(conn)

        def set_timer(fn, seconds):
            timer = {"fn": fn, "seconds": seconds, "cancelled": False}
            self.timers.append(timer)

            def cancel():
                timer["cancelled"] = True
            return cancel

        options = dict(create=create, destroy=destroy, max_size=2, acquire_timeout=0.5,
                       idle_timeout=1.0, now=lambda: self.t, set_timer=set_timer)
        options.update(overrides)
        self.pool = lesson.Pool(**options)
        return self.pool

    def fire(self):
        for timer in self.timers:
            if not timer["cancelled"]:
                timer["fn"]()

    async def asyncTearDown(self):
        # Never leave pending work behind, even when the starter fails.
        for task in asyncio.all_tasks():
            if task is not asyncio.current_task():
                task.cancel()

    async def test_creates_lazily_and_reuses_a_released_connection(self):
        pool = self.make()
        self.assertEqual(self.created, [])
        a = await pool.acquire()
        pool.release(a)
        b = await pool.acquire()
        self.assertIs(b, a)
        self.assertEqual(len(self.created), 1)

    async def test_most_recently_released_connection_is_lent_first(self):
        pool = self.make()
        a = await pool.acquire()
        b = await pool.acquire()
        pool.release(a)
        pool.release(b)
        self.assertIs(await pool.acquire(), b)
        self.assertIs(await pool.acquire(), a)

    async def test_never_exceeds_max_and_queues_the_rest(self):
        pool = self.make()
        await pool.acquire()
        await pool.acquire()
        third = start(pool.acquire())
        await flush()
        self.assertFalse(third.done())
        self.assertEqual(len(self.created), 2)
        self.assertEqual(pool.stats, {"size": 2, "idle": 0, "in_use": 2, "waiting": 1})

    async def test_release_hands_the_connection_to_the_oldest_waiter(self):
        pool = self.make(max_size=1)
        a = await pool.acquire()
        first = start(pool.acquire())
        second = start(pool.acquire())
        await flush()
        pool.release(a)
        await flush()
        self.assertIs(first.result(), a)
        self.assertFalse(second.done())
        pool.release(a)
        await flush()
        self.assertIs(second.result(), a)
        self.assertEqual(len(self.created), 1)

    async def test_acquire_times_out_and_leaves_the_queue(self):
        pool = self.make(max_size=1)
        a = await pool.acquire()
        waiting = start(pool.acquire())
        await flush()
        self.assertEqual(self.timers[-1]["seconds"], 0.5)
        self.fire()
        await flush()
        self.assertIsInstance(waiting.exception(), lesson.PoolTimeoutError)
        self.assertEqual(pool.stats["waiting"], 0)
        pool.release(a)
        self.assertEqual(pool.stats, {"size": 1, "idle": 1, "in_use": 0, "waiting": 0},
                         "the timed-out caller must not receive the connection")

    async def test_a_served_waiter_cancels_its_timer(self):
        pool = self.make(max_size=1)
        a = await pool.acquire()
        waiting = start(pool.acquire())
        await flush()
        pool.release(a)
        await flush()
        self.assertIs(waiting.result(), a)
        self.assertTrue(all(t["cancelled"] for t in self.timers))

    async def test_a_cancelled_acquire_leaves_the_queue(self):
        pool = self.make(max_size=1)
        a = await pool.acquire()
        waiting = start(pool.acquire())
        await flush()
        waiting.cancel()
        await flush()
        self.assertEqual(pool.stats["waiting"], 0)
        pool.release(a)
        self.assertEqual(pool.stats["idle"], 1)

    async def test_connection_idle_for_the_timeout_is_destroyed_and_replaced(self):
        pool = self.make()
        a = await pool.acquire()
        pool.release(a)
        self.t = 1.0
        b = await pool.acquire()
        self.assertIsNot(b, a)
        self.assertEqual(self.destroyed, [a])
        self.assertEqual(len(self.created), 2)

    async def test_connection_just_under_the_idle_timeout_is_reused(self):
        pool = self.make()
        a = await pool.acquire()
        pool.release(a)
        self.t = 0.999
        self.assertIs(await pool.acquire(), a)
        self.assertEqual(self.destroyed, [])

    async def test_idle_age_counts_from_release(self):
        pool = self.make()
        a = await pool.acquire()
        self.t = 5.0
        pool.release(a)
        self.t = 5.5
        self.assertIs(await pool.acquire(), a)

    async def test_evict_idle_destroys_only_stale_connections(self):
        pool = self.make(max_size=3)
        a = await pool.acquire()
        b = await pool.acquire()
        c = await pool.acquire()
        pool.release(a)
        self.t = 0.6
        pool.release(b)
        self.t = 1.1  # a idle 1.1, b idle 0.5, c lent
        self.assertEqual(await pool.evict_idle(), 1)
        self.assertEqual(self.destroyed, [a])
        self.assertEqual(pool.stats, {"size": 2, "idle": 1, "in_use": 1, "waiting": 0})
        self.assertEqual(await pool.evict_idle(), 0)
        pool.release(c)

    async def test_release_with_error_destroys_and_frees_the_slot(self):
        pool = self.make(max_size=1)
        a = await pool.acquire()
        waiting = start(pool.acquire())
        await flush()
        pool.release(a, ConnectionResetError("reset"))
        await flush()
        self.assertEqual(self.destroyed, [a])
        self.assertEqual(len(self.created), 2)
        self.assertIsNot(waiting.result(), a)
        self.assertEqual(pool.stats, {"size": 1, "idle": 0, "in_use": 1, "waiting": 0})

    async def test_broken_connection_is_never_lent_again(self):
        pool = self.make()
        a = await pool.acquire()
        pool.release(a, OSError("broken"))
        self.assertIsNot(await pool.acquire(), a)

    async def test_slot_is_freed_only_after_destroy_finishes(self):
        gate = asyncio.Event()

        async def slow_destroy(conn):
            await gate.wait()

        pool = self.make(max_size=1, destroy=slow_destroy)
        a = await pool.acquire()
        waiting = start(pool.acquire())
        await flush()
        pool.release(a, OSError("broken"))
        await flush()
        self.assertEqual(len(self.created), 1, "no replacement while the old connection is closing")
        self.assertFalse(waiting.done())
        gate.set()
        await flush()
        self.assertEqual(len(self.created), 2)
        self.assertEqual(waiting.result().id, 2)

    async def test_validate_runs_on_borrow_and_unhealthy_connections_are_destroyed(self):
        bad = set()

        async def validate(conn):
            return conn.id not in bad

        pool = self.make(validate=validate)
        a = await pool.acquire()
        pool.release(a)
        bad.add(a.id)
        b = await pool.acquire()
        self.assertIsNot(b, a)
        self.assertEqual(self.destroyed, [a])

    async def test_validate_skips_unhealthy_connections_until_one_is_healthy(self):
        bad = set()
        pool = self.make(max_size=3, validate=lambda conn: conn.id not in bad)
        a = await pool.acquire()
        b = await pool.acquire()
        c = await pool.acquire()
        pool.release(a)
        pool.release(b)
        pool.release(c)
        bad.update({b.id, c.id})
        self.assertIs(await pool.acquire(), a)
        self.assertEqual(sorted(x.id for x in self.destroyed), [b.id, c.id])
        self.assertEqual(len(self.created), 3)

    async def test_validate_that_raises_counts_as_unhealthy(self):
        def validate(conn):
            raise RuntimeError("probe failed")

        pool = self.make(validate=validate)
        a = await pool.acquire()
        pool.release(a)
        self.assertIsNot(await pool.acquire(), a)
        self.assertEqual(self.destroyed, [a])

    async def test_validate_is_not_called_for_new_connections_or_handoffs(self):
        calls = []
        pool = self.make(max_size=1, validate=lambda conn: calls.append(conn) or True)
        a = await pool.acquire()
        waiting = start(pool.acquire())
        await flush()
        pool.release(a)
        await flush()
        self.assertIs(waiting.result(), a)
        self.assertEqual(calls, [])

    async def test_failing_create_rejects_that_acquire_and_frees_the_slot(self):
        state = {"fail": True}

        async def create():
            if state["fail"]:
                raise ConnectionRefusedError("refused")
            return Conn("ok")

        pool = self.make(max_size=1, create=create)
        with self.assertRaises(ConnectionRefusedError):
            await pool.acquire()
        self.assertEqual(pool.stats, {"size": 0, "idle": 0, "in_use": 0, "waiting": 0})
        state["fail"] = False
        self.assertEqual((await pool.acquire()).id, "ok")

    async def test_release_of_a_connection_that_is_not_lent_raises(self):
        pool = self.make()
        a = await pool.acquire()
        pool.release(a)
        with self.assertRaisesRegex(ValueError, "not checked out"):
            pool.release(a)
        with self.assertRaisesRegex(ValueError, "not checked out"):
            pool.release(Conn("stranger"))
        self.assertEqual(pool.stats["idle"], 1, "a rejected release must not change the pool")

    async def test_close_rejects_waiters_and_waits_for_lent_connections(self):
        pool = self.make()
        a = await pool.acquire()
        b = await pool.acquire()
        waiters = [start(pool.acquire()), start(pool.acquire())]
        await flush()
        closing = start(pool.close())
        await flush()
        for waiter in waiters:
            self.assertIsInstance(waiter.exception(), lesson.PoolClosedError)
        self.assertFalse(closing.done(), "close waits for lent connections")
        pool.release(a)
        await flush()
        self.assertFalse(closing.done())
        pool.release(b)
        await flush()
        self.assertTrue(closing.done())
        self.assertEqual(len(self.destroyed), 2)
        with self.assertRaises(lesson.PoolClosedError):
            await pool.acquire()
        self.assertEqual(pool.stats, {"size": 0, "idle": 0, "in_use": 0, "waiting": 0})

    async def test_close_destroys_idle_connections_and_can_be_repeated(self):
        pool = self.make()
        a = await pool.acquire()
        b = await pool.acquire()
        pool.release(a)
        pool.release(b)
        await pool.close()
        self.assertEqual(len(self.destroyed), 2)
        await pool.close()
        self.assertEqual(len(self.destroyed), 2)

    async def test_close_finishes_even_when_destroy_raises(self):
        async def destroy(conn):
            raise RuntimeError("already closed")

        pool = self.make(destroy=destroy)
        pool.release(await pool.acquire())
        await pool.close()
        self.assertEqual(pool.stats["size"], 0)

    async def test_close_waits_for_a_connection_that_is_still_being_created(self):
        gate = asyncio.Event()

        async def create():
            await gate.wait()
            return Conn("late")

        pool = self.make(create=create)
        acquiring = start(pool.acquire())
        await flush()
        closing = start(pool.close())
        await flush()
        self.assertIsInstance(acquiring.exception(), lesson.PoolClosedError)
        self.assertFalse(closing.done())
        gate.set()
        await flush()
        self.assertTrue(closing.done())
        self.assertEqual([c.id for c in self.destroyed], ["late"])

    async def test_pools_real_tcp_connections_and_drops_one_the_server_closed(self):
        server_writers = []

        async def handle(reader, writer):
            server_writers.append(writer)
            try:
                while data := await reader.read(1024):
                    writer.write(data)
                    await writer.drain()
            except ConnectionError:
                pass

        server = await asyncio.start_server(handle, "127.0.0.1", 0)
        port = server.sockets[0].getsockname()[1]
        pool = None
        try:
            async def connect():
                return await asyncio.open_connection("127.0.0.1", port)

            async def close_conn(conn):
                conn[1].close()

            def alive(conn):
                reader, writer = conn
                return not writer.is_closing() and not reader.at_eof()

            async def round_trip(conn, text):
                reader, writer = conn
                writer.write(text)
                return await asyncio.wait_for(reader.readexactly(len(text)), 5)

            pool = lesson.Pool(connect, close_conn, alive, max_size=2)
            first = await pool.acquire()
            self.assertEqual(await round_trip(first, b"ping"), b"ping")
            pool.release(first)
            again = await pool.acquire()
            self.assertIs(again, first, "the idle socket is reused")
            self.assertEqual(await round_trip(again, b"pong"), b"pong")
            self.assertEqual(len(server_writers), 1)
            pool.release(again)

            server_writers[0].close()
            await asyncio.wait_for(first[0].read(), 5)  # returns b"" at end of stream

            replacement = await pool.acquire()
            self.assertIsNot(replacement, first)
            self.assertEqual(await round_trip(replacement, b"hello"), b"hello")
            self.assertEqual(len(server_writers), 2)
            pool.release(replacement)
            await pool.close()
            self.assertTrue(replacement[1].is_closing())
        finally:
            if pool is not None:
                try:
                    await asyncio.wait_for(pool.close(), 1)
                except Exception:
                    pass
            for writer in server_writers:
                writer.close()
            server.close()
            await server.wait_closed()


if __name__ == "__main__":
    unittest.main()
