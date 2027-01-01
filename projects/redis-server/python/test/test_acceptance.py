import os
import random
import socket
import sys
import threading
import time
import unittest

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))

import redis_server as m  # noqa: E402


def cmd(*args):
    out = b"*%d\r\n" % len(args)
    for a in args:
        raw = str(a).encode()
        out += b"$%d\r\n%s\r\n" % (len(raw), raw)
    return out


class Clock:
    def __init__(self, start=1_000_000):
        self.t = start

    def now(self):
        return self.t

    def advance(self, ms):
        self.t += ms


# ------------------------------------------------------------------ parser


class ParserTest(unittest.TestCase):
    def test_arrays_of_bulk_strings(self):
        p = m.RespParser()
        self.assertEqual(p.push(cmd("SET", "k", "v") + cmd("GET", "k")), [["SET", "k", "v"], ["GET", "k"]])

    def test_inline_commands(self):
        p = m.RespParser()
        self.assertEqual(p.push(b"PING\r\nSET  a   1\r\n"), [["PING"], ["SET", "a", "1"]])

    def test_input_split_at_every_byte_boundary(self):
        data = cmd("SET", "key", "va\r\nlue") + b"PING\r\n" + cmd("ECHO", "héllo")
        p = m.RespParser()
        out = []
        for i in range(len(data)):
            out.extend(p.push(data[i : i + 1]))
        self.assertEqual(out, [["SET", "key", "va\r\nlue"], ["PING"], ["ECHO", "héllo"]])

    def test_input_split_at_random_boundaries(self):
        data = b"".join(cmd("SET", f"k{i}", "x" * (i * 7)) + b"PING\r\n" for i in range(40))
        expected = []
        for i in range(40):
            expected += [["SET", f"k{i}", "x" * (i * 7)], ["PING"]]
        rng = random.Random(1234)
        for _ in range(20):
            p = m.RespParser()
            out = []
            pos = 0
            while pos < len(data):
                step = rng.randint(1, 50)
                out.extend(p.push(data[pos : pos + step]))
                pos += step
            self.assertEqual(out, expected)

    def test_multibyte_character_split_inside_a_bulk(self):
        data = cmd("ECHO", "€€€")
        p = m.RespParser()
        out = p.push(data[:-6]) + p.push(data[-6:-4]) + p.push(data[-4:])
        self.assertEqual(out, [["ECHO", "€€€"]])

    def test_bulk_lengths_count_bytes_and_payloads_may_contain_crlf(self):
        p = m.RespParser()
        self.assertEqual(p.push("*2\r\n$4\r\nECHO\r\n$8\r\n€\r\nabc\r\n".encode()), [["ECHO", "€\r\nabc"]])

    def test_ignores_empty_arrays_and_blank_inline_lines_waits_for_incomplete_commands(self):
        p = m.RespParser()
        self.assertEqual(p.push(b"*0\r\n\r\n"), [])
        self.assertEqual(p.push(b"*2\r\n$4\r\nECHO\r\n$5\r\nhel"), [])
        self.assertEqual(p.push(b"lo\r\n"), [["ECHO", "hello"]])

    def test_malformed_input_raises_a_protocol_error(self):
        bad = [b"*x\r\n", b"*1\r\n:5\r\n", b"*1\r\n$abc\r\n", b"*1\r\n$-5\r\n", b"*99999999999\r\n", b"*1\r\n$999999999999\r\n"]
        for data in bad:
            with self.subTest(data=data):
                with self.assertRaisesRegex(m.ProtocolError, r"^Protocol error"):
                    m.RespParser().push(data)

    def test_oversized_inline_line_is_a_protocol_error(self):
        with self.assertRaises(m.ProtocolError):
            m.RespParser().push(b"x" * (64 * 1024 + 1))


# ------------------------------------------------------------------ encoders


class EncodersTest(unittest.TestCase):
    def test_encoders(self):
        self.assertEqual(m.simple("OK"), b"+OK\r\n")
        self.assertEqual(m.error("ERR boom"), b"-ERR boom\r\n")
        self.assertEqual(m.integer(-3), b":-3\r\n")
        self.assertEqual(m.bulk("héllo"), "$6\r\nhéllo\r\n".encode())
        self.assertEqual(m.bulk(""), b"$0\r\n\r\n")
        self.assertEqual(m.bulk(None), b"$-1\r\n")
        self.assertEqual(m.array([m.bulk("a"), m.integer(1), None]), b"*3\r\n$1\r\na\r\n:1\r\n$-1\r\n")
        self.assertEqual(m.array([]), b"*0\r\n")


# ------------------------------------------------------------------ commands


class CommandsTest(unittest.TestCase):
    def store(self, now=None):
        s = m.Store(now)
        return lambda *args: s.execute([str(a) for a in args])

    def test_ping_echo_case_insensitive_unknown_arity(self):
        run = self.store()
        self.assertEqual(run("PING"), b"+PONG\r\n")
        self.assertEqual(run("ping", "hi"), b"$2\r\nhi\r\n")
        self.assertEqual(run("echo", "x"), b"$1\r\nx\r\n")
        self.assertEqual(run("FOO", "a"), b"-ERR unknown command 'FOO'\r\n")
        self.assertEqual(run("get"), b"-ERR wrong number of arguments for 'get' command\r\n")
        self.assertEqual(run("GET", "a", "b"), b"-ERR wrong number of arguments for 'get' command\r\n")
        self.assertEqual(run("constructor"), b"-ERR unknown command 'constructor'\r\n")
        self.assertEqual(run("__class__"), b"-ERR unknown command '__class__'\r\n")

    def test_set_get_del_exists(self):
        run = self.store()
        self.assertEqual(run("SET", "a", "1"), b"+OK\r\n")
        self.assertEqual(run("GET", "a"), b"$1\r\n1\r\n")
        self.assertEqual(run("GET", "missing"), b"$-1\r\n")
        self.assertEqual(run("EXISTS", "a", "a", "zz"), b":2\r\n")
        self.assertEqual(run("DEL", "a", "zz"), b":1\r\n")
        self.assertEqual(run("GET", "a"), b"$-1\r\n")
        self.assertEqual(run("SET", "e", ""), b"+OK\r\n")
        self.assertEqual(run("GET", "e"), b"$0\r\n\r\n")

    def test_set_options_nx_xx_and_syntax_errors(self):
        run = self.store()
        self.assertEqual(run("SET", "k", "1", "NX"), b"+OK\r\n")
        self.assertEqual(run("SET", "k", "2", "NX"), b"$-1\r\n")
        self.assertEqual(run("GET", "k"), b"$1\r\n1\r\n")
        self.assertEqual(run("SET", "new", "1", "XX"), b"$-1\r\n")
        self.assertEqual(run("SET", "k", "3", "xx"), b"+OK\r\n")
        self.assertEqual(run("GET", "k"), b"$1\r\n3\r\n")
        self.assertTrue(run("SET", "k", "1", "NX", "XX").startswith(b"-ERR syntax error"))
        self.assertTrue(run("SET", "k", "1", "BOGUS").startswith(b"-ERR syntax error"))
        self.assertTrue(run("SET", "k", "1", "EX", "0").startswith(b"-ERR"))
        self.assertTrue(run("SET", "k", "1", "EX", "abc").startswith(b"-ERR"))

    def test_expiry_ex_px_ttl_pttl_persist_expire_and_lazy_deletion(self):
        c = Clock()
        run = self.store(c.now)
        run("SET", "a", "1", "EX", "10")
        run("SET", "b", "1", "PX", "1500")
        run("SET", "c", "1")
        self.assertEqual(run("TTL", "a"), b":10\r\n")
        self.assertEqual(run("PTTL", "b"), b":1500\r\n")
        self.assertEqual(run("TTL", "c"), b":-1\r\n")
        self.assertEqual(run("TTL", "nope"), b":-2\r\n")
        self.assertEqual(run("PTTL", "nope"), b":-2\r\n")
        c.advance(4000)
        self.assertEqual(run("TTL", "a"), b":6\r\n")
        self.assertEqual(run("EXPIRE", "c", "5"), b":1\r\n")
        self.assertEqual(run("EXPIRE", "nope", "5"), b":0\r\n")
        self.assertEqual(run("PERSIST", "c"), b":1\r\n")
        self.assertEqual(run("PERSIST", "c"), b":0\r\n")
        self.assertEqual(run("TTL", "c"), b":-1\r\n")
        c.advance(6000)
        self.assertEqual(run("GET", "a"), b"$-1\r\n")
        self.assertEqual(run("EXISTS", "b"), b":0\r\n")
        self.assertEqual(run("TYPE", "a"), b"+none\r\n")
        self.assertEqual(run("DBSIZE"), b":1\r\n")

    def test_ttl_rounds_to_the_nearest_second(self):
        c = Clock()
        run = self.store(c.now)
        run("SET", "a", "1", "PX", "1400")
        run("SET", "b", "1", "PX", "1500")
        self.assertEqual(run("TTL", "a"), b":1\r\n")
        self.assertEqual(run("TTL", "b"), b":2\r\n")

    def test_set_clears_a_previous_ttl_expire_zero_or_negative_deletes(self):
        c = Clock()
        run = self.store(c.now)
        run("SET", "a", "1", "EX", "5")
        run("SET", "a", "2")
        self.assertEqual(run("TTL", "a"), b":-1\r\n")
        self.assertEqual(run("PEXPIRE", "a", "-1"), b":1\r\n")
        self.assertEqual(run("EXISTS", "a"), b":0\r\n")

    def test_incr_decr_incrby_and_integer_errors(self):
        run = self.store()
        self.assertEqual(run("INCR", "n"), b":1\r\n")
        self.assertEqual(run("INCRBY", "n", "10"), b":11\r\n")
        self.assertEqual(run("DECR", "n"), b":10\r\n")
        self.assertEqual(run("GET", "n"), b"$2\r\n10\r\n")
        run("SET", "s", "abc")
        self.assertEqual(run("INCR", "s"), b"-ERR value is not an integer or out of range\r\n")
        self.assertEqual(run("INCRBY", "n", "x"), b"-ERR value is not an integer or out of range\r\n")
        # Redis integers are signed 64-bit. (The JavaScript suite uses 2**53 - 1 here.)
        run("SET", "big", "9223372036854775807")
        self.assertTrue(run("INCR", "big").startswith(b"-ERR"))
        run("SET", "small", "-9223372036854775808")
        self.assertTrue(run("DECR", "small").startswith(b"-ERR"))
        self.assertEqual(run("INCRBY", "n", "9007199254740993"), b":9007199254741003\r\n")

    def test_append_strlen_mget_mset(self):
        run = self.store()
        self.assertEqual(run("APPEND", "k", "héllo"), b":6\r\n")
        self.assertEqual(run("APPEND", "k", "!"), b":7\r\n")
        self.assertEqual(run("STRLEN", "k"), b":7\r\n")
        self.assertEqual(run("STRLEN", "none"), b":0\r\n")
        self.assertEqual(run("MSET", "a", "1", "b", "2"), b"+OK\r\n")
        self.assertEqual(run("MGET", "a", "zz", "b"), b"*3\r\n$1\r\n1\r\n$-1\r\n$1\r\n2\r\n")
        self.assertTrue(run("MSET", "a").startswith(b"-ERR"))

    def test_keys_with_glob_patterns_type_flushall(self):
        run = self.store()
        run("MSET", "user:1", "a", "user:2", "b", "order:1", "c", "a.b", "d")
        self.assertEqual(run("KEYS", "user:*"), b"*2\r\n$6\r\nuser:1\r\n$6\r\nuser:2\r\n")
        self.assertEqual(run("KEYS", "user:?"), b"*2\r\n$6\r\nuser:1\r\n$6\r\nuser:2\r\n")
        self.assertEqual(run("KEYS", "a.b"), b"*1\r\n$3\r\na.b\r\n")
        self.assertEqual(run("KEYS", "aXb"), b"*0\r\n")
        self.assertEqual(run("KEYS", "*:[12]"), b"*3\r\n$6\r\nuser:1\r\n$6\r\nuser:2\r\n$7\r\norder:1\r\n")
        self.assertEqual(run("TYPE", "user:1"), b"+string\r\n")
        self.assertEqual(run("FLUSHALL"), b"+OK\r\n")
        self.assertEqual(run("DBSIZE"), b":0\r\n")

    def test_lists(self):
        run = self.store()
        self.assertEqual(run("RPUSH", "l", "a", "b", "c"), b":3\r\n")
        self.assertEqual(run("LPUSH", "l", "z", "y"), b":5\r\n")  # y z a b c
        self.assertEqual(run("LRANGE", "l", "0", "-1"), b"*5\r\n$1\r\ny\r\n$1\r\nz\r\n$1\r\na\r\n$1\r\nb\r\n$1\r\nc\r\n")
        self.assertEqual(run("LRANGE", "l", "1", "2"), b"*2\r\n$1\r\nz\r\n$1\r\na\r\n")
        self.assertEqual(run("LRANGE", "l", "-2", "-1"), b"*2\r\n$1\r\nb\r\n$1\r\nc\r\n")
        self.assertEqual(run("LRANGE", "l", "3", "100"), b"*2\r\n$1\r\nb\r\n$1\r\nc\r\n")
        self.assertEqual(run("LRANGE", "l", "10", "20"), b"*0\r\n")
        self.assertEqual(run("LRANGE", "nope", "0", "-1"), b"*0\r\n")
        self.assertEqual(run("LLEN", "l"), b":5\r\n")
        self.assertEqual(run("LPOP", "l"), b"$1\r\ny\r\n")
        self.assertEqual(run("RPOP", "l"), b"$1\r\nc\r\n")
        self.assertEqual(run("TYPE", "l"), b"+list\r\n")
        run("LPOP", "l")
        run("LPOP", "l")
        run("LPOP", "l")
        self.assertEqual(run("LPOP", "l"), b"$-1\r\n")
        self.assertEqual(run("EXISTS", "l"), b":0\r\n", "empty lists are deleted")

    def test_hashes(self):
        run = self.store()
        self.assertEqual(run("HSET", "h", "a", "1", "b", "2"), b":2\r\n")
        self.assertEqual(run("HSET", "h", "a", "9", "c", "3"), b":1\r\n")
        self.assertEqual(run("HGET", "h", "a"), b"$1\r\n9\r\n")
        self.assertEqual(run("HGET", "h", "zz"), b"$-1\r\n")
        self.assertEqual(run("HLEN", "h"), b":3\r\n")
        self.assertEqual(run("HGETALL", "h"), b"*6\r\n$1\r\na\r\n$1\r\n9\r\n$1\r\nb\r\n$1\r\n2\r\n$1\r\nc\r\n$1\r\n3\r\n")
        self.assertEqual(run("HDEL", "h", "a", "zz"), b":1\r\n")
        self.assertEqual(run("TYPE", "h"), b"+hash\r\n")
        run("HDEL", "h", "b", "c")
        self.assertEqual(run("EXISTS", "h"), b":0\r\n")
        self.assertEqual(run("HGETALL", "h"), b"*0\r\n")
        self.assertTrue(run("HSET", "h", "a").startswith(b"-ERR wrong number"))

    def test_wrongtype_errors(self):
        run = self.store()
        run("RPUSH", "l", "x")
        run("HSET", "h", "a", "1")
        run("SET", "s", "1")
        wrong = b"-WRONGTYPE Operation against a key holding the wrong kind of value\r\n"
        self.assertEqual(run("GET", "l"), wrong)
        self.assertEqual(run("GET", "h"), wrong)
        self.assertEqual(run("LPUSH", "s", "x"), wrong)
        self.assertEqual(run("HGET", "l", "a"), wrong)
        self.assertEqual(run("INCR", "h"), wrong)
        self.assertEqual(run("LLEN", "h"), wrong)
        self.assertEqual(run("SET", "l", "overwrites"), b"+OK\r\n", "SET replaces any type")

    def test_ttl_survives_pushes_but_not_set_expired_lists_vanish(self):
        c = Clock()
        run = self.store(c.now)
        run("RPUSH", "l", "a")
        run("EXPIRE", "l", "10")
        run("RPUSH", "l", "b")
        self.assertEqual(run("TTL", "l"), b":10\r\n")
        c.advance(10_000)
        self.assertEqual(run("LLEN", "l"), b":0\r\n")
        self.assertEqual(run("TYPE", "l"), b"+none\r\n")

    def test_concurrent_incr_from_many_threads_is_consistent(self):
        s = m.Store()
        threads = [threading.Thread(target=lambda: [s.execute(["INCR", "n"]) for _ in range(500)]) for _ in range(8)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(s.execute(["GET", "n"]), b"$4\r\n4000\r\n")


# ------------------------------------------------------------------ server


class Client:
    def __init__(self, port):
        self.sock = socket.create_connection(("127.0.0.1", port), timeout=2)
        self.data = b""

    def send(self, data):
        self.sock.sendall(data)

    def read_until(self, cond, timeout=2.0):
        """Read until cond(data) is true, the peer closes, or the timeout passes."""
        deadline = time.monotonic() + timeout
        while not cond(self.data):
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            self.sock.settimeout(remaining)
            try:
                chunk = self.sock.recv(65536)
            except (socket.timeout, ConnectionError):
                break
            if not chunk:
                break
            self.data += chunk
        return self.data

    def read_exact(self, n, timeout=2.0):
        return self.read_until(lambda d: len(d) >= n, timeout)

    def closed_by_peer(self, timeout=2.0):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            self.sock.settimeout(max(0.01, deadline - time.monotonic()))
            try:
                chunk = self.sock.recv(65536)
            except socket.timeout:
                return False
            except ConnectionError:
                return True
            if not chunk:
                return True
            self.data += chunk
        return False


class ServerTest(unittest.TestCase):
    def start(self, now=None):
        server = m.create_server("127.0.0.1", 0, now)
        thread = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True)
        thread.start()

        def stop():
            server.shutdown()
            server.server_close()
            thread.join(2)

        self.addCleanup(stop)
        return server.server_address[1]

    def client(self, port):
        c = Client(port)
        self.addCleanup(c.sock.close)
        return c

    def test_round_trip_with_a_resp_client(self):
        c = self.client(self.start())
        c.send(cmd("SET", "greeting", "hello") + cmd("GET", "greeting"))
        expected = b"+OK\r\n$5\r\nhello\r\n"
        self.assertEqual(c.read_exact(len(expected)), expected)

    def test_pipelined_commands_answered_in_order_even_split_across_packets(self):
        c = self.client(self.start())
        c.sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        data = cmd("INCR", "n") + b"INCR n\r\n" + cmd("INCR", "n") + cmd("GET", "n")
        for i in range(0, len(data), 5):
            c.send(data[i : i + 5])
            time.sleep(0.002)
        expected = b":1\r\n:2\r\n:3\r\n$1\r\n3\r\n"
        self.assertEqual(c.read_exact(len(expected)), expected)

    def test_many_pipelined_commands_in_one_write(self):
        c = self.client(self.start())
        c.send(b"".join(cmd("INCR", "counter") for _ in range(500)))
        expected = b"".join(b":%d\r\n" % i for i in range(1, 501))
        self.assertEqual(c.read_exact(len(expected), 5), expected)

    def test_byte_at_a_time_over_the_socket(self):
        c = self.client(self.start())
        c.sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        data = cmd("SET", "k", "va\r\nlue") + cmd("GET", "k")
        for i in range(len(data)):
            c.send(data[i : i + 1])
        expected = b"+OK\r\n$7\r\nva\r\nlue\r\n"
        self.assertEqual(c.read_exact(len(expected)), expected)

    def test_connections_share_one_keyspace(self):
        port = self.start()
        a = self.client(port)
        b = self.client(port)
        a.send(cmd("SET", "shared", "42"))
        self.assertEqual(a.read_exact(5), b"+OK\r\n")
        b.send(cmd("GET", "shared"))
        self.assertEqual(b.read_exact(8), b"$2\r\n42\r\n")

    def test_expiry_uses_the_injected_clock(self):
        clock = Clock()
        k = self.client(self.start(clock.now))
        k.send(cmd("SET", "a", "1", "EX", "5") + cmd("TTL", "a"))
        self.assertEqual(k.read_until(lambda d: b":5\r\n" in d), b"+OK\r\n:5\r\n")
        clock.advance(6000)
        k.send(cmd("GET", "a"))
        self.assertTrue(k.read_until(lambda d: d.endswith(b"$-1\r\n")).endswith(b"$-1\r\n"))

    def test_quit_replies_ok_and_closes_commands_after_it_are_ignored(self):
        port = self.start()
        c = self.client(port)
        c.send(cmd("QUIT") + cmd("SET", "x", "1"))
        self.assertTrue(c.closed_by_peer())
        self.assertEqual(c.data, b"+OK\r\n")
        d = self.client(port)
        d.send(cmd("EXISTS", "x"))
        self.assertEqual(d.read_exact(4), b":0\r\n")

    def test_protocol_errors_get_an_error_reply_and_the_connection_is_closed(self):
        c = self.client(self.start())
        c.send(b"*1\r\n:oops\r\n")
        self.assertTrue(c.closed_by_peer())
        self.assertTrue(c.data.startswith(b"-ERR Protocol error"), c.data)

    def test_a_large_value_survives_chunked_delivery(self):
        c = self.client(self.start())
        c.send(cmd("SET", "big", "x" * 300_000) + cmd("STRLEN", "big"))
        expected = b"+OK\r\n:300000\r\n"
        self.assertEqual(c.read_exact(len(expected), 5), expected)

    def test_a_dropped_client_does_not_disturb_the_others(self):
        port = self.start()
        a = self.client(port)
        a.send(b"*2\r\n$3\r\nGET\r\n$5\r\nhel")  # incomplete, then gone
        a.sock.close()
        b = self.client(port)
        b.send(cmd("PING"))
        self.assertEqual(b.read_exact(7), b"+PONG\r\n")


if __name__ == "__main__":
    unittest.main()
