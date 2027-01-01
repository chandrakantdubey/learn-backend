"""Reverse proxy and load balancer (reference solution). Standard library only."""

import base64
import http.client
import json
import re
import secrets
import select
import socket
import threading
import time
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler
from typing import Callable
from urllib.parse import urlsplit

HOP_BY_HOP = frozenset(
    ["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade", "proxy-connection"]
)
RETRYABLE_METHODS = frozenset(["GET", "HEAD", "OPTIONS"])
UPSTREAM_FAILURE_STATUS = frozenset([502, 503, 504])
REQUEST_ID = re.compile(r"[A-Za-z0-9_-]{1,64}")
CHUNK = 64 * 1024


@dataclass(frozen=True)
class BackendStatus:
    target: str
    healthy: bool
    failures: int
    ejected_until: float | None


@dataclass
class Proxy:
    handler: type  # BaseHTTPRequestHandler subclass, give it to ThreadingHTTPServer
    pool: object  # has status() -> list[BackendStatus]


def _default_now() -> float:
    return time.time() * 1000


def _strip_hop_by_hop(headers: list[tuple[str, str]]) -> list[tuple[str, str]]:
    drop = set(HOP_BY_HOP)
    for name, value in headers:
        if name.lower() == "connection":
            drop.update(token.strip().lower() for token in value.split(",") if token.strip())
    return [(n, v) for n, v in headers if n.lower() not in drop]


def _without(headers: list[tuple[str, str]], *names: str) -> list[tuple[str, str]]:
    lowered = set(names)
    return [(n, v) for n, v in headers if n.lower() not in lowered]


def _joined(headers: list[tuple[str, str]], name: str) -> str | None:
    values = [v for n, v in headers if n.lower() == name]
    return ", ".join(values) if values else None


def _append_via(existing: str | None) -> str:
    return f"{existing}, 1.1 proxy" if existing else "1.1 proxy"


class _Backend:
    def __init__(self, target: str):
        try:
            parts = urlsplit(target)
            port = parts.port
        except (ValueError, AttributeError) as err:
            raise TypeError(f"invalid target {target!r}") from err
        if parts.scheme != "http" or not parts.hostname:
            raise TypeError(f"only http targets are supported: {target!r}")
        self.target = target
        self.hostname = parts.hostname
        self.port = port or 80
        host = f"[{self.hostname}]" if ":" in self.hostname else self.hostname
        self.host_header = host if self.port == 80 else f"{host}:{self.port}"
        self.failures = 0
        self.ejected_until = 0.0


class _Pool:
    """Round-robin selection and passive health state. Thread safe."""

    def __init__(self, targets, now, failure_threshold, cooldown_ms):
        if not isinstance(targets, (list, tuple)) or len(targets) == 0:
            raise TypeError("targets must be a non-empty list")
        self.backends = [_Backend(t) for t in targets]
        self._now = now
        self._threshold = failure_threshold
        self._cooldown = cooldown_ms
        self._cursor = 0
        self._lock = threading.Lock()

    def _ejected(self, backend) -> bool:
        return backend.ejected_until > self._now()

    def pick(self, tried: set):
        with self._lock:
            n = len(self.backends)
            for i in range(n):
                index = (self._cursor + i) % n
                backend = self.backends[index]
                if self._ejected(backend) or index in tried:
                    continue
                self._cursor = (index + 1) % n
                return index, backend
        return None

    def has_alternative(self, tried: set) -> bool:
        with self._lock:
            return any(not self._ejected(b) and i not in tried for i, b in enumerate(self.backends))

    def fail(self, backend) -> None:
        with self._lock:
            backend.failures += 1
            if backend.failures >= self._threshold:
                backend.ejected_until = self._now() + self._cooldown

    def succeed(self, backend) -> None:
        with self._lock:
            backend.failures = 0
            backend.ejected_until = 0.0

    def status(self) -> list[BackendStatus]:
        with self._lock:
            return [
                BackendStatus(b.target, not self._ejected(b), b.failures, b.ejected_until if self._ejected(b) else None)
                for b in self.backends
            ]


class _UpstreamError(Exception):
    def __init__(self, kind: str):
        super().__init__(kind)
        self.kind = kind  # "timeout" or "connect"


class _ClientGone(Exception):
    pass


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
    pool = _Pool(targets, now, failure_threshold, cooldown_ms)

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        timeout = None

        def log_message(self, format, *args):
            pass

        # ---- request body (streamed, never buffered whole)

        def _body_framing(self):
            """Returns ("none", 0), ("length", n) or ("chunked", 0) for the request body."""
            if "chunked" in (self.headers.get("Transfer-Encoding") or "").lower():
                return "chunked", 0
            length = self.headers.get("Content-Length")
            if length is not None and length.strip().isdigit() and int(length) > 0:
                return "length", int(length)
            return "none", 0

        def _read_exact_stream(self, remaining):
            self._body_started = True
            while remaining > 0:
                try:
                    data = self.rfile.read1(min(remaining, CHUNK))
                except OSError as err:
                    raise _ClientGone() from err
                if not data:
                    raise _ClientGone()
                remaining -= len(data)
                yield data

        def _read_chunked_stream(self):
            self._body_started = True
            try:
                yield from self._read_chunks()
            except OSError as err:
                raise _ClientGone() from err

        def _read_chunks(self):
            while True:
                line = self.rfile.readline(1024)
                if not line:
                    raise _ClientGone()
                try:
                    size = int(line.split(b";")[0].strip() or b"x", 16)
                except ValueError as err:
                    raise _ClientGone() from err
                if size == 0:
                    while True:  # trailers
                        trailer = self.rfile.readline(65536)
                        if trailer in (b"\r\n", b"\n", b""):
                            return
                for data in self._read_exact_stream(size):
                    yield data
                self.rfile.readline(8)

        def _body_stream(self):
            kind, length = self._body_framing()
            if kind == "length":
                return self._read_exact_stream(length)
            if kind == "chunked":
                return self._read_chunked_stream()
            return iter(())

        def _drain_body(self) -> None:
            """Consume an unread request body so the client can read our answer."""
            kind, length = self._body_framing()
            if kind == "none":
                return
            if kind == "chunked" or length > 1024 * 1024:
                self.close_connection = True
                return
            try:
                for _ in self._read_exact_stream(length):
                    pass
            except (OSError, _ClientGone):
                self.close_connection = True

        # ---- headers

        def _request_headers(self, backend, request_id):
            headers = _strip_hop_by_hop(list(self.headers.items()))
            headers = _without(headers, "x-forwarded-for", "x-forwarded-proto", "x-forwarded-host", "via", "host", "x-request-id")
            ip = self.client_address[0]
            if ip.startswith("::ffff:"):
                ip = ip[len("::ffff:"):]
            incoming_for = _joined(list(self.headers.items()), "x-forwarded-for")
            headers.append(("X-Forwarded-For", f"{incoming_for}, {ip}" if trust_forwarded and incoming_for else ip))
            headers.append(("X-Forwarded-Proto", "http"))
            headers.append(("X-Forwarded-Host", self.headers.get("Host") or ""))
            headers.append(("Via", _append_via(_joined(list(self.headers.items()), "via"))))
            headers.append(("Host", backend.host_header))
            headers.append(("X-Request-Id", request_id))
            return headers

        # ---- one upstream attempt

        def _attempt(self, backend, headers, send_body):
            conn = http.client.HTTPConnection(backend.hostname, backend.port, timeout=timeout_ms / 1000)
            try:
                conn.putrequest(self.command, self.path, skip_host=True, skip_accept_encoding=True)
                kind, length = self._body_framing() if send_body else ("none", 0)
                for name, value in headers:
                    conn.putheader(name, value)
                if kind == "chunked":
                    conn.putheader("Transfer-Encoding", "chunked")
                conn.endheaders()
                if kind != "none":
                    for data in self._body_stream():
                        if kind == "chunked":
                            conn.send(b"%x\r\n" % len(data) + data + b"\r\n")
                        else:
                            conn.send(data)
                    if kind == "chunked":
                        conn.send(b"0\r\n\r\n")
                sock = conn.sock  # http.client drops conn.sock for close-delimited responses
                response = conn.getresponse()
                sock.settimeout(None)
                return conn, response, sock
            except _ClientGone:
                conn.close()
                raise
            except TimeoutError as err:
                conn.close()
                raise _UpstreamError("timeout") from err
            except (OSError, http.client.HTTPException) as err:
                conn.close()
                raise _UpstreamError("connect") from err

        # ---- answering

        def _send_json_error(self, status, code, message):
            body = json.dumps({"error": {"code": code, "message": message}}).encode()
            self.send_response_only(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        def _watch_client(self, sock, done, gone):
            """Close the upstream connection as soon as the client hangs up."""
            client = self.connection
            while not done.is_set():
                try:
                    readable, _, _ = select.select([client], [], [], 0.02)
                    if not readable:
                        continue
                    if client.recv(1, socket.MSG_PEEK):
                        return  # pipelined request data: not a disconnect
                except (OSError, ValueError):
                    pass
                gone.set()
                try:
                    sock.shutdown(socket.SHUT_RDWR)
                except OSError:
                    pass
                return

        def _relay(self, conn, response, sock, request_id):
            status = response.status
            headers = _strip_hop_by_hop(response.getheaders())
            headers = _without(headers, "via", "x-request-id")
            headers.append(("Via", _append_via(response.getheader("Via"))))
            headers.append(("X-Request-Id", request_id))
            bodyless = self.command == "HEAD" or status in (204, 304) or status < 200
            chunked_out = False
            if response.chunked:
                headers = _without(headers, "content-length")
            if not bodyless:
                if response.length is not None and not response.chunked:
                    pass  # keep the upstream Content-Length
                elif self.request_version == "HTTP/1.1":
                    headers.append(("Transfer-Encoding", "chunked"))
                    chunked_out = True
                else:
                    self.close_connection = True

            done = threading.Event()
            gone = threading.Event()
            watcher = threading.Thread(target=self._watch_client, args=(sock, done, gone), daemon=True)
            watcher.start()
            try:
                self.send_response_only(status, response.reason)
                for name, value in headers:
                    self.send_header(name, value)
                self.end_headers()
                if bodyless:
                    return
                expected = response.length if not response.chunked else None
                received = 0
                while True:
                    try:
                        data = response.read1(CHUNK)
                    except (OSError, http.client.HTTPException, ValueError):
                        data = None
                    if gone.is_set():
                        self.close_connection = True
                        return
                    if data is None:
                        self.close_connection = True  # upstream died after the headers
                        return
                    if not data:
                        break
                    received += len(data)
                    if chunked_out:
                        self.wfile.write(b"%x\r\n" % len(data) + data + b"\r\n")
                    else:
                        self.wfile.write(data)
                if expected is not None and received < expected:
                    self.close_connection = True
                    return
                if chunked_out:
                    self.wfile.write(b"0\r\n\r\n")
            except OSError:
                self.close_connection = True  # client went away
            finally:
                done.set()
                watcher.join()
                conn.close()

        def _handle(self):
            retryable = self.command in RETRYABLE_METHODS
            if retryable:
                self._drain_body()  # a body on GET/HEAD/OPTIONS is not forwarded
            self._body_started = False
            incoming_id = self.headers.get("X-Request-Id")
            if incoming_id is not None and REQUEST_ID.fullmatch(incoming_id):
                request_id = incoming_id
            else:
                request_id = base64.urlsafe_b64encode(secrets.token_bytes(16)).rstrip(b"=").decode()

            tried: set[int] = set()
            last_kind = None
            attempts = 0
            while True:
                picked = pool.pick(tried)
                if picked is None:
                    break
                index, backend = picked
                tried.add(index)
                attempts += 1
                try:
                    conn, response, sock = self._attempt(backend, self._request_headers(backend, request_id), not retryable)
                except _ClientGone:
                    self.close_connection = True
                    return
                except _UpstreamError as err:
                    pool.fail(backend)
                    last_kind = err.kind
                    if not retryable or attempts > max_retries:
                        break
                    continue
                if response.status in UPSTREAM_FAILURE_STATUS:
                    pool.fail(backend)
                    if retryable and attempts <= max_retries and pool.has_alternative(tried):
                        conn.close()
                        last_kind = "status"
                        continue
                else:
                    pool.succeed(backend)
                self._relay(conn, response, sock, request_id)
                return

            if self._body_started:
                self.close_connection = True  # the body was partly forwarded; the connection is unusable
            else:
                self._drain_body()
            if not tried:
                self._send_json_error(503, "no_healthy_upstream", "No healthy upstream is available")
            elif last_kind == "timeout":
                self._send_json_error(504, "gateway_timeout", "The upstream did not respond in time")
            else:
                self._send_json_error(502, "bad_gateway", "The upstream request failed")

        def handle_one_request(self):
            try:
                super().handle_one_request()
            except (ConnectionError, TimeoutError):
                self.close_connection = True

    def dispatch(self):
        self._handle()

    for method in ("GET", "HEAD", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"):
        setattr(Handler, f"do_{method}", dispatch)

    return Proxy(handler=Handler, pool=pool)
