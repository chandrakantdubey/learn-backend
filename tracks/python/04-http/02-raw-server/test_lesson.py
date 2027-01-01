import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import http.client
import json
import threading
from http.server import ThreadingHTTPServer


class ServerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), lesson.make_handler())
        cls.server.daemon_threads = True
        cls.thread = threading.Thread(target=cls.server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(5)

    def request(self, method, path):
        conn = http.client.HTTPConnection("127.0.0.1", self.server.server_address[1], timeout=5)
        try:
            conn.request(method, path)
            res = conn.getresponse()
            body = res.read()
            return res.status, {k.lower(): v for k, v in res.getheaders()}, body
        finally:
            conn.close()

    def test_health(self):
        status, headers, body = self.request("GET", "/health")
        self.assertEqual((status, json.loads(body)), (200, {"status": "ok"}))
        self.assertEqual(headers["content-type"], "application/json")
        self.assertEqual(int(headers["content-length"]), len(body))

    def test_head_has_headers_but_no_body(self):
        g_status, g_headers, g_body = self.request("GET", "/health")
        status, headers, body = self.request("HEAD", "/health")
        self.assertEqual((status, body), (200, b""))
        self.assertEqual(headers["content-length"], g_headers["content-length"])
        self.assertEqual(headers["content-type"], "application/json")

    def test_echo(self):
        status, _, body = self.request("GET", "/echo?msg=hi%20there&x=1")
        self.assertEqual((status, json.loads(body)), (200, {"msg": "hi there"}))

    def test_echo_requires_msg(self):
        status, _, body = self.request("GET", "/echo")
        self.assertEqual((status, json.loads(body)), (400, {"error": {"code": "missing_param", "message": "msg is required"}}))

    def test_method_not_allowed(self):
        for method, path, allow in (("POST", "/health", "GET, HEAD"), ("DELETE", "/echo", "GET"), ("PUT", "/health", "GET, HEAD")):
            status, headers, body = self.request(method, path)
            self.assertEqual(status, 405, (method, path))
            self.assertEqual(headers["allow"], allow)
            self.assertEqual(json.loads(body)["error"]["code"], "method_not_allowed")

    def test_not_found(self):
        for path in ("/", "/healthz", "/health/extra"):
            status, headers, body = self.request("GET", path)
            self.assertEqual((status, json.loads(body)["error"]["code"]), (404, "not_found"), path)
            self.assertEqual(headers["content-type"], "application/json")


if __name__ == "__main__":
    unittest.main()
