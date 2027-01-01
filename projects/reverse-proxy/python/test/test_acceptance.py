import hashlib
import http.client
import json
import os
import re
import socket
import sys
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))
import reverse_proxy as m  # noqa: E402

LOCAL = "127.0.0.1"
ID_PATTERN = re.compile(r"[A-Za-z0-9_-]{16,64}")


class Backend:
    """A backend whose behaviour the tests control. mode: ok, down, hang, 503."""

    def __init__(self, name, handler=None):
        self.name = name
        self.mode = "ok"
        self.handler = handler
        self.hits = 0
        self.requests = []
        self.release = threading.Event()
        self._lock = threading.Lock()
        backend = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, format, *args):
                pass

            def handle_any(self):
                try:
                    self.answer()
                except OSError:
                    self.close_connection = True  # the peer went away

            def answer(self):
                with backend._lock:
                    backend.hits += 1
                length = int(self.headers.get("Content-Length") or 0)
                if backend.handler and getattr(backend.handler, "raw", False):
                    backend.handler(self, backend)
                    return
                body = self.rfile.read(length) if length else b""
                record = {"method": self.command, "url": self.path, "headers": self.headers, "body": body}
                with backend._lock:
                    backend.requests.append(record)
                if backend.mode == "down":
                    self.close_connection = True  # close without answering
                    return
                if backend.mode == "hang":
                    backend.release.wait(10)
                    return
                if backend.mode == "503":
                    data = b"unavailable"
                    self.send_response(503)
                    self.send_header("Content-Type", "text/plain")
                    self.send_header("Content-Length", str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
                    return
                if backend.handler:
                    backend.handler(self, record, backend)
                    return
                data = json.dumps({"backend": backend.name, "method": self.command, "url": self.path, "body": body.decode("latin-1")}).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("X-Backend", backend.name)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(data)

            do_GET = do_HEAD = do_POST = do_PUT = do_DELETE = do_OPTIONS = handle_any

        self.server = ThreadingHTTPServer((LOCAL, 0), Handler)
        self.port = self.server.server_address[1]
        self.url = f"http://{LOCAL}:{self.port}"
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True)
        self.thread.start()

    def close(self):
        self.release.set()
        self.server.shutdown()
        self.server.server_close()


def raw(fn):
    fn.raw = True
    return fn


class Response:
    def __init__(self, status, headers, body, complete):
        self.status = status
        self.headers = headers
        self.body = body
        self.complete = complete

    def json(self):
        return json.loads(self.body)


def request(port, method="GET", path="/", headers=None, body=None):
    conn = http.client.HTTPConnection(LOCAL, port, timeout=10)
    try:
        conn.request(method, path, body=body, headers=headers or {})
        response = conn.getresponse()
        try:
            data, complete = response.read(), True
        except http.client.IncompleteRead as err:
            data, complete = err.partial, False
        return Response(response.status, response.headers, data, complete)
    finally:
        conn.close()


def dead_url():
    s = socket.socket()
    s.bind((LOCAL, 0))
    port = s.getsockname()[1]
    s.close()
    return f"http://{LOCAL}:{port}"


class Started:
    def __init__(self, proxy, port, clock):
        self.pool = proxy.pool
        self.port = port
        self.clock = clock


class ReverseProxyTest(unittest.TestCase):
    def backend(self, name, handler=None):
        backend = Backend(name, handler)
        self.addCleanup(backend.close)
        return backend

    def start_proxy(self, targets, **options):
        clock = type("Clock", (), {"t": 1_000_000})()
        options.setdefault("timeout_ms", 400)
        proxy = m.create_proxy(targets, now=lambda: clock.t, **options)
        server = ThreadingHTTPServer((LOCAL, 0), proxy.handler)
        thread = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True)
        thread.start()

        def close():
            server.shutdown()
            server.server_close()

        self.addCleanup(close)
        return Started(proxy, server.server_address[1], clock)

    # ------------------------------------------------------------------ construction

    def test_invalid_targets_are_rejected(self):
        for targets in ([], None, "http://a.test", ["not a url"], ["https://secure.test"], ["ftp://x.test"], ["http://ok.test", ""]):
            with self.subTest(targets=targets):
                with self.assertRaises(TypeError):
                    m.create_proxy(targets)

    # ------------------------------------------------------------------ balancing and forwarding

    def test_round_robin_rotates_across_backends_in_order(self):
        a, b, c = self.backend("a"), self.backend("b"), self.backend("c")
        proxy = self.start_proxy([a.url, b.url, c.url])
        seen = [request(proxy.port).headers["X-Backend"] for _ in range(7)]
        self.assertEqual(seen, ["a", "b", "c", "a", "b", "c", "a"])

    def test_concurrent_requests_are_spread_evenly(self):
        a, b = self.backend("a"), self.backend("b")
        proxy = self.start_proxy([a.url, b.url])
        threads = [threading.Thread(target=request, args=(proxy.port,)) for _ in range(40)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(10)
        self.assertEqual(a.hits, 20)
        self.assertEqual(b.hits, 20)

    def test_method_path_query_body_and_status_are_forwarded(self):
        def handler(h, record, backend):
            data = f"got {len(record['body'])} bytes".encode()
            h.send_response(201)
            h.send_header("Content-Type", "text/plain")
            h.send_header("Location", "/made/1")
            h.send_header("Content-Length", str(len(data)))
            h.end_headers()
            h.wfile.write(data)

        a = self.backend("a", handler)
        proxy = self.start_proxy([a.url])
        r = request(proxy.port, "POST", "/orders/1?x=1&y=%20z", {"Content-Type": "application/json"}, '{"hello":"world"}')
        self.assertEqual(r.status, 201)
        self.assertEqual(r.headers["Location"], "/made/1")
        self.assertEqual(r.body, b"got 17 bytes")
        first = a.requests[0]
        self.assertEqual([first["method"], first["url"], first["body"]], ["POST", "/orders/1?x=1&y=%20z", b'{"hello":"world"}'])

    def test_upstream_status_codes_and_bodies_pass_through_unchanged(self):
        def handler(h, record, backend):
            code = 404 if record["url"] == "/missing" else 500
            data = f"status {code}".encode()
            h.send_response(code)
            h.send_header("Content-Type", "text/plain")
            h.send_header("Content-Length", str(len(data)))
            h.end_headers()
            h.wfile.write(data)

        a = self.backend("a", handler)
        proxy = self.start_proxy([a.url])
        self.assertEqual(request(proxy.port, path="/missing").status, 404)
        self.assertEqual(request(proxy.port, path="/boom").body, b"status 500")
        self.assertEqual([s.failures for s in proxy.pool.status()], [0], "404 and 500 are not health failures")

    def test_head_requests_keep_the_content_length_and_have_no_body(self):
        def handler(h, record, backend):
            h.send_response(200)
            h.send_header("Content-Length", "1234")
            h.end_headers()

        a = self.backend("a", handler)
        proxy = self.start_proxy([a.url])
        r = request(proxy.port, "HEAD")
        self.assertEqual(r.status, 200)
        self.assertEqual(r.headers["Content-Length"], "1234")
        self.assertEqual(len(r.body), 0)

    def test_large_bodies_are_streamed_intact_in_both_directions(self):
        payload = bytes((i * 31 + (i >> 8)) & 255 for i in range(6 * 1024 * 1024))
        digest = hashlib.sha256(payload).hexdigest()

        def handler(h, record, backend):
            h.send_response(200)
            h.send_header("X-Hash", hashlib.sha256(record["body"]).hexdigest())
            h.send_header("Content-Length", str(len(record["body"])))
            h.end_headers()
            h.wfile.write(record["body"])

        a = self.backend("a", handler)
        proxy = self.start_proxy([a.url], timeout_ms=5000)
        r = request(proxy.port, "PUT", "/blob", body=payload)
        self.assertEqual(r.headers["X-Hash"], digest)
        self.assertEqual(hashlib.sha256(r.body).hexdigest(), digest)

    def test_request_bodies_are_streamed_not_buffered(self):
        first_seen = threading.Event()

        @raw
        def handler(h, backend):
            length = int(h.headers["Content-Length"])
            head = h.rfile.read(5)
            first_seen.set()
            rest = h.rfile.read(length - 5)
            data = json.dumps({"head": head.decode(), "rest": len(rest)}).encode()
            h.send_response(200)
            h.send_header("Content-Length", str(len(data)))
            h.end_headers()
            h.wfile.write(data)

        a = self.backend("a", handler)
        proxy = self.start_proxy([a.url], timeout_ms=5000)
        conn = http.client.HTTPConnection(LOCAL, proxy.port, timeout=10)
        self.addCleanup(conn.close)
        conn.putrequest("POST", "/upload")
        conn.putheader("Content-Length", "1005")
        conn.endheaders()
        conn.send(b"hello")
        self.assertTrue(first_seen.wait(2), "the backend must receive the first bytes before the upload ends")
        conn.send(b"x" * 1000)
        response = conn.getresponse()
        self.assertEqual(json.loads(response.read()), {"head": "hello", "rest": 1000})

    def test_responses_stream_the_first_chunk_arrives_long_before_the_backend_finishes(self):
        @raw
        def handler(h, backend):
            h.send_response(200)
            h.send_header("Content-Type", "text/plain")
            h.end_headers()
            for part in (b"one ", b"two ", b"three"):
                h.wfile.write(part)
                time.sleep(0.15)

        a = self.backend("a", handler)
        proxy = self.start_proxy([a.url])
        started = time.monotonic()
        conn = http.client.HTTPConnection(LOCAL, proxy.port, timeout=10)
        self.addCleanup(conn.close)
        conn.request("GET", "/")
        response = conn.getresponse()
        self.assertTrue(response.read1(100))
        first_chunk_at = time.monotonic() - started
        self.assertLess(first_chunk_at, 0.12, f"first chunk after {first_chunk_at * 1000:.0f} ms")

    # ------------------------------------------------------------------ headers

    def test_hop_by_hop_request_headers_are_removed_including_ones_named_by_connection(self):
        a = self.backend("a")
        proxy = self.start_proxy([a.url])
        request(
            proxy.port,
            headers={
                "Connection": "keep-alive, x-secret",
                "Keep-Alive": "timeout=5",
                "X-Secret": "hide-me",
                "TE": "trailers",
                "Proxy-Authorization": "Basic abc",
                "Upgrade": "h2c",
                "X-Custom": "keep-me",
                "Accept": "text/plain",
            },
        )
        h = a.requests[0]["headers"]
        for name in ("keep-alive", "x-secret", "te", "proxy-authorization", "upgrade"):
            self.assertIsNone(h.get(name), name)
        self.assertEqual(h["x-custom"], "keep-me")
        self.assertEqual(h["accept"], "text/plain")

    def test_hop_by_hop_response_headers_are_removed_set_cookie_repeats_survive(self):
        def handler(h, record, backend):
            h.send_response(200)
            h.send_header("Connection", "x-private")
            h.send_header("X-Private", "secret")
            h.send_header("Keep-Alive", "timeout=5")
            h.send_header("Set-Cookie", "a=1; HttpOnly")
            h.send_header("Set-Cookie", "b=2; Secure")
            h.send_header("X-Public", "yes")
            h.send_header("Content-Length", "2")
            h.end_headers()
            h.wfile.write(b"ok")

        a = self.backend("a", handler)
        proxy = self.start_proxy([a.url])
        r = request(proxy.port)
        self.assertIsNone(r.headers["X-Private"])
        self.assertIsNone(r.headers["Keep-Alive"])
        self.assertEqual(r.headers["X-Public"], "yes")
        self.assertEqual(r.headers.get_all("Set-Cookie"), ["a=1; HttpOnly", "b=2; Secure"])

    def test_host_is_rewritten_to_the_backend_forwarding_headers_describe_the_client(self):
        a = self.backend("a")
        proxy = self.start_proxy([a.url])
        request(proxy.port, headers={"Host": "shop.example.com", "Via": "1.0 edge"})
        h = a.requests[0]["headers"]
        self.assertEqual(h["host"], f"{LOCAL}:{a.port}")
        self.assertEqual(h["x-forwarded-host"], "shop.example.com")
        self.assertEqual(h["x-forwarded-proto"], "http")
        self.assertEqual(h["x-forwarded-for"], "127.0.0.1")
        self.assertEqual(h["via"], "1.0 edge, 1.1 proxy")
        self.assertEqual(request(proxy.port).headers["Via"], "1.1 proxy")

    def test_a_spoofed_x_forwarded_for_is_replaced_unless_the_proxy_is_told_to_trust_it(self):
        a = self.backend("a")
        strict = self.start_proxy([a.url])
        request(strict.port, headers={"X-Forwarded-For": "6.6.6.6"})
        self.assertEqual(a.requests[0]["headers"]["x-forwarded-for"], "127.0.0.1")
        trusting = self.start_proxy([a.url], trust_forwarded=True)
        request(trusting.port, headers={"X-Forwarded-For": "6.6.6.6, 7.7.7.7"})
        self.assertEqual(a.requests[1]["headers"]["x-forwarded-for"], "6.6.6.6, 7.7.7.7, 127.0.0.1")

    def test_x_request_id_generated_preserved_when_valid_replaced_when_invalid_echoed(self):
        a = self.backend("a")
        proxy = self.start_proxy([a.url])
        generated = request(proxy.port)
        self.assertRegex(generated.headers["X-Request-Id"], ID_PATTERN)
        self.assertEqual(a.requests[0]["headers"]["x-request-id"], generated.headers["X-Request-Id"])
        kept = request(proxy.port, headers={"X-Request-Id": "req-123_ABC"})
        self.assertEqual(kept.headers["X-Request-Id"], "req-123_ABC")
        bad = request(proxy.port, headers={"X-Request-Id": "has spaces & junk"})
        self.assertRegex(bad.headers["X-Request-Id"], ID_PATTERN)
        self.assertNotEqual(generated.headers["X-Request-Id"], request(proxy.port).headers["X-Request-Id"])

    # ------------------------------------------------------------------ failures

    def test_a_dead_backend_gives_502_with_a_json_error(self):
        proxy = self.start_proxy([dead_url()])
        r = request(proxy.port)
        self.assertEqual(r.status, 502)
        self.assertEqual(r.json()["error"]["code"], "bad_gateway")
        self.assertIn("json", r.headers["Content-Type"])

    def test_a_backend_that_never_answers_gives_504_after_the_timeout(self):
        a = self.backend("a")
        a.mode = "hang"
        proxy = self.start_proxy([a.url], timeout_ms=150)
        started = time.monotonic()
        r = request(proxy.port, "POST", body="x")
        self.assertEqual(r.status, 504)
        self.assertEqual(r.json()["error"]["code"], "gateway_timeout")
        self.assertLess(time.monotonic() - started, 1.5)

    def test_get_is_retried_on_another_backend_post_is_not(self):
        dead = dead_url()
        good = self.backend("good")
        proxy = self.start_proxy([dead, good.url], failure_threshold=100)
        get = request(proxy.port)
        self.assertEqual(get.status, 200)
        self.assertEqual(get.headers["X-Backend"], "good")
        proxy2 = self.start_proxy([dead, good.url], failure_threshold=100)
        post = request(proxy2.port, "POST", body="payload")
        self.assertEqual(post.status, 502, "the POST must not be replayed on the healthy backend")
        self.assertEqual(good.hits, 1, "only the earlier GET reached the good backend")

    def test_max_retries_bounds_the_number_of_extra_attempts(self):
        dead1, dead2 = dead_url(), dead_url()
        good = self.backend("good")
        none = self.start_proxy([dead1, dead2, good.url], max_retries=0, failure_threshold=100)
        self.assertEqual(request(none.port).status, 502)
        one = self.start_proxy([dead1, dead2, good.url], max_retries=1, failure_threshold=100)
        self.assertEqual(request(one.port).status, 502)
        two = self.start_proxy([dead1, dead2, good.url], max_retries=2, failure_threshold=100)
        self.assertEqual(request(two.port).status, 200)

    def test_an_upstream_503_on_a_get_is_retried_elsewhere_with_nowhere_to_go_it_is_returned(self):
        sick = self.backend("sick")
        sick.mode = "503"
        good = self.backend("good")
        proxy = self.start_proxy([sick.url, good.url])
        r = request(proxy.port)
        self.assertEqual([r.status, r.headers["X-Backend"]], [200, "good"])
        alone = self.start_proxy([sick.url])
        r2 = request(alone.port)
        self.assertEqual(r2.status, 503)
        self.assertEqual(r2.body, b"unavailable")

    def test_a_backend_that_dies_mid_response_breaks_the_client_connection(self):
        @raw
        def handler(h, backend):
            h.send_response(200)
            h.send_header("Content-Length", "1000")
            h.end_headers()
            h.wfile.write(b"partial")
            time.sleep(0.03)
            h.close_connection = True

        a = self.backend("a", handler)
        proxy = self.start_proxy([a.url])
        try:
            r = request(proxy.port)
            outcome = (r.complete, len(r.body))
        except (OSError, http.client.HTTPException):
            outcome = (False, 0)
        self.assertFalse(outcome[0])
        self.assertLess(outcome[1], 1000)

    # ------------------------------------------------------------------ passive health checking

    def test_consecutive_failures_eject_a_backend_traffic_moves_to_the_others(self):
        bad = self.backend("bad")
        bad.mode = "down"
        good = self.backend("good")
        proxy = self.start_proxy([bad.url, good.url], max_retries=0, failure_threshold=3)
        statuses = [request(proxy.port).status for _ in range(6)]
        self.assertEqual(statuses, [502, 200, 502, 200, 502, 200])
        s0, s1 = proxy.pool.status()
        self.assertEqual([s0.healthy, s0.failures, s0.ejected_until], [False, 3, proxy.clock.t + 10_000])
        self.assertEqual([s1.healthy, s1.failures, s1.ejected_until], [True, 0, None])
        hits_before = bad.hits
        for _ in range(6):
            self.assertEqual(request(proxy.port).status, 200)
        self.assertEqual(bad.hits, hits_before, "an ejected backend receives no traffic")
        self.assertEqual(good.hits, 3 + 6)

    def test_a_success_in_between_resets_the_failure_counter(self):
        flaky = self.backend("flaky")
        other = self.backend("other")
        proxy = self.start_proxy([flaky.url, other.url], max_retries=0, failure_threshold=2)
        for mode in ("down", "ok", "down", "ok", "down"):
            flaky.mode = mode
            request(proxy.port)
            request(proxy.port)
        self.assertTrue(proxy.pool.status()[0].healthy)

    def test_after_the_cooldown_failure_re_ejects_at_once_success_restores_it(self):
        flaky = self.backend("flaky")
        flaky.mode = "down"
        good = self.backend("good")
        proxy = self.start_proxy([flaky.url, good.url], max_retries=0, failure_threshold=2, cooldown_ms=5000)
        for _ in range(4):
            request(proxy.port)
        self.assertFalse(proxy.pool.status()[0].healthy)

        proxy.clock.t += 4999
        self.assertFalse(proxy.pool.status()[0].healthy)
        proxy.clock.t += 1
        self.assertTrue(proxy.pool.status()[0].healthy, "eligible again after the cooldown")
        before = flaky.hits
        statuses = sorted([request(proxy.port).status, request(proxy.port).status])
        self.assertEqual(statuses, [200, 502])
        self.assertEqual(flaky.hits, before + 1)
        self.assertFalse(proxy.pool.status()[0].healthy, "a single failure re-ejects it")
        self.assertEqual(proxy.pool.status()[0].ejected_until, proxy.clock.t + 5000)

        flaky.mode = "ok"
        proxy.clock.t += 5000
        for _ in range(4):
            request(proxy.port)
        s0 = proxy.pool.status()[0]
        self.assertEqual([s0.healthy, s0.failures], [True, 0])

    def test_when_every_backend_is_ejected_the_proxy_answers_503_without_contacting_any(self):
        a = self.backend("a")
        a.mode = "down"
        b = self.backend("b")
        b.mode = "down"
        proxy = self.start_proxy([a.url, b.url], max_retries=0, failure_threshold=1)
        request(proxy.port)
        request(proxy.port)
        hits = a.hits + b.hits
        r = request(proxy.port)
        self.assertEqual(r.status, 503)
        self.assertEqual(r.json()["error"]["code"], "no_healthy_upstream")
        self.assertEqual(a.hits + b.hits, hits)

    def test_upstream_5xx_statuses_count_as_failures_for_health_other_statuses_do_not(self):
        sick = self.backend("sick")
        sick.mode = "503"
        good = self.backend("good")
        proxy = self.start_proxy([sick.url, good.url], max_retries=0, failure_threshold=2)
        for _ in range(4):
            request(proxy.port)
        self.assertFalse(proxy.pool.status()[0].healthy)

    # ------------------------------------------------------------------ disconnects

    def test_when_the_client_disconnects_the_upstream_request_is_cancelled(self):
        upstream_closed = threading.Event()

        @raw
        def handler(h, backend):
            h.send_response(200)
            h.send_header("Content-Type", "text/plain")
            h.end_headers()
            try:
                h.wfile.write(b"start")
                while not backend.release.is_set():
                    time.sleep(0.03)
                    h.wfile.write(b".")
            except OSError:
                upstream_closed.set()

        a = self.backend("a", handler)
        proxy = self.start_proxy([a.url])
        conn = http.client.HTTPConnection(LOCAL, proxy.port, timeout=10)
        conn.request("GET", "/")
        response = conn.getresponse()
        self.assertTrue(response.read1(100))
        conn.close()
        self.assertTrue(upstream_closed.wait(2), "the backend must see the connection close")

    def test_a_client_that_disconnects_mid_upload_does_not_crash_the_proxy(self):
        a = self.backend("a")
        proxy = self.start_proxy([a.url])
        s = socket.create_connection((LOCAL, proxy.port), timeout=5)
        s.sendall(b"POST / HTTP/1.1\r\nHost: x\r\nContent-Length: 1000000\r\n\r\n" + b"x" * 1000)
        time.sleep(0.03)
        s.close()
        time.sleep(0.05)
        self.assertEqual(request(proxy.port).status, 200)


if __name__ == "__main__":
    unittest.main()
