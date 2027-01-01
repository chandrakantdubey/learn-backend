"""Redis-compatible server: RESP2 parser, encoders, a keyspace and a TCP server."""

import re
import socketserver
import threading
import time

MAX_BULK = 512 * 1024 * 1024
MAX_ARRAY = 1_048_576
MAX_INLINE = 64 * 1024

WRONGTYPE = b"-WRONGTYPE Operation against a key holding the wrong kind of value\r\n"
NOT_INT = b"-ERR value is not an integer or out of range\r\n"
SYNTAX = b"-ERR syntax error\r\n"

_INT = re.compile(r"-?[0-9]+")
_DIGITS = re.compile(r"[0-9]+")


class ProtocolError(Exception):
    """Malformed RESP input. The message starts with "Protocol error"."""

    def __init__(self, message):
        super().__init__(f"Protocol error: {message}")


def _decode(raw):
    return raw.decode("utf-8", errors="replace")


class RespParser:
    """Incremental parser. push() returns the commands completed by the new bytes."""

    def __init__(self):
        self._buf = b""

    def push(self, chunk):
        self._buf += chunk
        commands = []
        pos = 0
        while True:
            result = self._parse_command(pos)
            if result is None:
                break
            args, pos = result
            if args:
                commands.append(args)
        self._buf = self._buf[pos:]
        return commands

    def _line(self, pos):
        end = self._buf.find(b"\r\n", pos)
        if end == -1:
            return None
        return _decode(self._buf[pos:end]), end + 2

    def _parse_command(self, pos):
        buf = self._buf
        if pos >= len(buf):
            return None
        if buf[pos] != 0x2A:  # '*'
            line = self._line(pos)
            if line is None:
                if len(buf) - pos > MAX_INLINE:
                    raise ProtocolError("too big inline request")
                return None
            return line[0].split(), line[1]
        header = self._line(pos)
        if header is None:
            return None
        text = header[0][1:]
        if not _INT.fullmatch(text) or int(text) > MAX_ARRAY:
            raise ProtocolError("invalid multibulk length")
        count = int(text)
        if count <= 0:
            return [], header[1]
        args = []
        cursor = header[1]
        for _ in range(count):
            if cursor >= len(buf):
                return None
            if buf[cursor] != 0x24:  # '$'
                raise ProtocolError(f"expected '$', got '{chr(buf[cursor])}'")
            len_line = self._line(cursor)
            if len_line is None:
                return None
            len_text = len_line[0][1:]
            if not _DIGITS.fullmatch(len_text) or int(len_text) > MAX_BULK:
                raise ProtocolError("invalid bulk length")
            length = int(len_text)
            start = len_line[1]
            if len(buf) < start + length + 2:
                return None
            args.append(_decode(buf[start : start + length]))
            cursor = start + length + 2
        return args, cursor


# ---------------------------------------------------------------- encoders (return bytes)


def simple(text):
    return f"+{text}\r\n".encode()


def error(text):
    return f"-{text}\r\n".encode()


def integer(n):
    return f":{n}\r\n".encode()


def bulk(text):
    if text is None:
        return b"$-1\r\n"
    raw = text.encode()
    return b"$%d\r\n%s\r\n" % (len(raw), raw)


def array(items):
    """`items` are already-encoded replies; None becomes a nil bulk."""
    return b"*%d\r\n" % len(items) + b"".join(b"$-1\r\n" if i is None else i for i in items)


# ---------------------------------------------------------------- keyspace


def _parse_int(text):
    if not _INT.fullmatch(text):
        return None
    n = int(text)
    return n if -(2**63) <= n < 2**63 else None


def _glob_to_regex(pattern):
    out = []
    i = 0
    while i < len(pattern):
        c = pattern[i]
        if c == "*":
            out.append(".*")
        elif c == "?":
            out.append(".")
        elif c == "[":
            end = pattern.find("]", i + 1)
            if end == -1:
                out.append(r"\[")
            else:
                body = pattern[i + 1 : end].replace("\\", "\\\\").replace("[", "\\[")
                if body.startswith("^"):
                    body = "\\" + body
                out.append(f"[{body}]" if body else "(?!)")
                i = end
        else:
            out.append(re.escape(c))
        i += 1
    return re.compile("".join(out), re.DOTALL)


class _Entry:
    __slots__ = ("type", "value", "expires_at")

    def __init__(self, type, value, expires_at=None):
        self.type = type
        self.value = value
        self.expires_at = expires_at


def _default_now():
    return int(time.time() * 1000)


class Store:
    """The keyspace. `now` returns the current time in milliseconds."""

    def __init__(self, now=None):
        self._now = now or _default_now
        self._data = {}
        self._lock = threading.Lock()
        # name -> (min args, max args or None, handler)
        self._commands = {
            "ping": (0, 1, lambda a: simple("PONG") if not a else bulk(a[0])),
            "echo": (1, 1, lambda a: bulk(a[0])),
            "set": (2, None, self._set),
            "get": (1, 1, self._get),
            "del": (1, None, self._del),
            "exists": (1, None, lambda keys: integer(sum(1 for k in keys if self._entry(k)))),
            "incr": (1, 1, lambda a: self._incr(a[0], 1)),
            "decr": (1, 1, lambda a: self._incr(a[0], -1)),
            "incrby": (2, 2, lambda a: self._incr(a[0], _parse_int(a[1]))),
            "append": (2, 2, self._append),
            "strlen": (1, 1, self._strlen),
            "mget": (1, None, self._mget),
            "mset": (2, None, self._mset),
            "expire": (2, 2, lambda a: self._expire(a[0], _parse_int(a[1]), 1000)),
            "pexpire": (2, 2, lambda a: self._expire(a[0], _parse_int(a[1]), 1)),
            "ttl": (1, 1, lambda a: self._ttl(a[0], True)),
            "pttl": (1, 1, lambda a: self._ttl(a[0], False)),
            "persist": (1, 1, self._persist),
            "type": (1, 1, lambda a: simple(self._type_name(a[0]))),
            "keys": (1, 1, self._keys),
            "dbsize": (0, 0, lambda a: integer(sum(1 for k in list(self._data) if self._entry(k)))),
            "flushall": (0, 0, self._flushall),
            "lpush": (2, None, lambda a: self._push(a[0], a[1:], True)),
            "rpush": (2, None, lambda a: self._push(a[0], a[1:], False)),
            "lpop": (1, 1, lambda a: self._pop(a[0], True)),
            "rpop": (1, 1, lambda a: self._pop(a[0], False)),
            "llen": (1, 1, self._llen),
            "lrange": (3, 3, self._lrange),
            "hset": (3, None, self._hset),
            "hget": (2, 2, self._hget),
            "hgetall": (1, 1, self._hgetall),
            "hdel": (2, None, self._hdel),
            "hlen": (1, 1, self._hlen),
        }

    def execute(self, args):
        """Run one command (a list of strings) and return the encoded reply."""
        name = args[0].lower()
        cmd = self._commands.get(name)
        if cmd is None:
            return error(f"ERR unknown command '{args[0]}'")
        low, high, handler = cmd
        argc = len(args) - 1
        if argc < low or (high is not None and argc > high):
            return error(f"ERR wrong number of arguments for '{name}' command")
        with self._lock:
            return handler(args[1:])

    # -- helpers

    def _entry(self, key):
        e = self._data.get(key)
        if e is not None and e.expires_at is not None and e.expires_at <= self._now():
            del self._data[key]
            return None
        return e

    def _typed(self, key, type):
        """Return (entry, wrong)."""
        e = self._entry(key)
        if e is not None and e.type != type:
            return None, True
        return e, False

    def _cleanup(self, key, e):
        if e is not None and e.type in ("list", "hash") and len(e.value) == 0:
            self._data.pop(key, None)

    def _type_name(self, key):
        e = self._entry(key)
        return e.type if e else "none"

    # -- strings

    def _set(self, args):
        key, value, *opts = args
        ttl = None
        nx = xx = False
        i = 0
        while i < len(opts):
            o = opts[i].upper()
            if o == "NX":
                nx = True
            elif o == "XX":
                xx = True
            elif o in ("EX", "PX") and i + 1 < len(opts):
                i += 1
                n = _parse_int(opts[i])
                if n is None or n <= 0:
                    return error("ERR invalid expire time in 'set' command")
                ttl = n * 1000 if o == "EX" else n
            else:
                return SYNTAX
            i += 1
        if nx and xx:
            return SYNTAX
        exists = self._entry(key) is not None
        if (nx and exists) or (xx and not exists):
            return bulk(None)
        self._data[key] = _Entry("string", value, None if ttl is None else self._now() + ttl)
        return simple("OK")

    def _get(self, args):
        e, wrong = self._typed(args[0], "string")
        return WRONGTYPE if wrong else bulk(e.value if e else None)

    def _del(self, keys):
        n = 0
        for k in keys:
            if self._entry(k) is not None:
                del self._data[k]
                n += 1
        return integer(n)

    def _incr(self, key, by):
        if by is None:
            return NOT_INT
        e, wrong = self._typed(key, "string")
        if wrong:
            return WRONGTYPE
        current = _parse_int(e.value) if e else 0
        if current is None or not -(2**63) <= current + by < 2**63:
            return NOT_INT
        if e:
            e.value = str(current + by)
        else:
            self._data[key] = _Entry("string", str(current + by))
        return integer(current + by)

    def _append(self, args):
        key, value = args
        e, wrong = self._typed(key, "string")
        if wrong:
            return WRONGTYPE
        if e:
            e.value += value
        else:
            e = self._data[key] = _Entry("string", value)
        return integer(len(e.value.encode()))

    def _strlen(self, args):
        e, wrong = self._typed(args[0], "string")
        return WRONGTYPE if wrong else integer(len(e.value.encode()) if e else 0)

    def _mget(self, keys):
        items = []
        for k in keys:
            e = self._entry(k)
            items.append(bulk(e.value) if e and e.type == "string" else None)
        return array(items)

    def _mset(self, args):
        if len(args) % 2:
            return error("ERR wrong number of arguments for 'mset' command")
        for i in range(0, len(args), 2):
            self._data[args[i]] = _Entry("string", args[i + 1])
        return simple("OK")

    # -- keys

    def _expire(self, key, amount, unit):
        if amount is None:
            return NOT_INT
        e = self._entry(key)
        if e is None:
            return integer(0)
        e.expires_at = self._now() + amount * unit
        if e.expires_at <= self._now():
            del self._data[key]
        return integer(1)

    def _ttl(self, key, seconds):
        e = self._entry(key)
        if e is None:
            return integer(-2)
        if e.expires_at is None:
            return integer(-1)
        ms = e.expires_at - self._now()
        # Round half up, like JavaScript's Math.round.
        return integer((ms + 500) // 1000 if seconds else ms)

    def _persist(self, args):
        e = self._entry(args[0])
        if e is None or e.expires_at is None:
            return integer(0)
        e.expires_at = None
        return integer(1)

    def _keys(self, args):
        try:
            regex = _glob_to_regex(args[0])
        except re.error:  # a malformed character class matches nothing
            return array([])
        return array([bulk(k) for k in list(self._data) if self._entry(k) and regex.fullmatch(k)])

    def _flushall(self, args):
        self._data.clear()
        return simple("OK")

    # -- lists

    def _push(self, key, values, left):
        e, wrong = self._typed(key, "list")
        if wrong:
            return WRONGTYPE
        if e is None:
            e = self._data[key] = _Entry("list", [])
        for v in values:
            if left:
                e.value.insert(0, v)
            else:
                e.value.append(v)
        return integer(len(e.value))

    def _pop(self, key, left):
        e, wrong = self._typed(key, "list")
        if wrong:
            return WRONGTYPE
        if e is None:
            return bulk(None)
        v = e.value.pop(0) if left else e.value.pop()
        self._cleanup(key, e)
        return bulk(v)

    def _llen(self, args):
        e, wrong = self._typed(args[0], "list")
        return WRONGTYPE if wrong else integer(len(e.value) if e else 0)

    def _lrange(self, args):
        key, a, b = args
        e, wrong = self._typed(key, "list")
        if wrong:
            return WRONGTYPE
        start, stop = _parse_int(a), _parse_int(b)
        if start is None or stop is None:
            return NOT_INT
        if e is None:
            return array([])
        n = len(e.value)
        if start < 0:
            start = max(0, n + start)
        if stop < 0:
            stop = n + stop
        return array([bulk(v) for v in e.value[start : min(stop, n - 1) + 1]])

    # -- hashes

    def _hset(self, args):
        key, *pairs = args
        if len(pairs) % 2:
            return error("ERR wrong number of arguments for 'hset' command")
        e, wrong = self._typed(key, "hash")
        if wrong:
            return WRONGTYPE
        if e is None:
            e = self._data[key] = _Entry("hash", {})
        added = 0
        for i in range(0, len(pairs), 2):
            if pairs[i] not in e.value:
                added += 1
            e.value[pairs[i]] = pairs[i + 1]
        return integer(added)

    def _hget(self, args):
        e, wrong = self._typed(args[0], "hash")
        return WRONGTYPE if wrong else bulk(e.value.get(args[1]) if e else None)

    def _hgetall(self, args):
        e, wrong = self._typed(args[0], "hash")
        if wrong:
            return WRONGTYPE
        return array([bulk(x) for pair in (e.value.items() if e else []) for x in pair])

    def _hdel(self, args):
        key, *fields = args
        e, wrong = self._typed(key, "hash")
        if wrong:
            return WRONGTYPE
        if e is None:
            return integer(0)
        n = 0
        for f in fields:
            if f in e.value:
                del e.value[f]
                n += 1
        self._cleanup(key, e)
        return integer(n)

    def _hlen(self, args):
        e, wrong = self._typed(args[0], "hash")
        return WRONGTYPE if wrong else integer(len(e.value) if e else 0)


# ---------------------------------------------------------------- server


class _Handler(socketserver.BaseRequestHandler):
    def handle(self):
        store = self.server.store
        parser = RespParser()
        sock = self.request
        while True:
            try:
                chunk = sock.recv(65536)
            except OSError:
                return
            if not chunk:
                return
            try:
                commands = parser.push(chunk)
            except ProtocolError as exc:
                self._send(error(f"ERR {exc}"))
                return
            out = b""
            for args in commands:
                if args[0].upper() == "QUIT":
                    self._send(out + simple("OK"))
                    return
                out += store.execute(args)
            if out and not self._send(out):
                return

    def _send(self, data):
        try:
            self.request.sendall(data)
            return True
        except OSError:
            return False


class _Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def create_server(host="127.0.0.1", port=0, now=None):
    """Return a bound socketserver.ThreadingTCPServer. The caller runs serve_forever()."""
    server = _Server((host, port), _Handler)
    server.store = Store(now)
    return server
