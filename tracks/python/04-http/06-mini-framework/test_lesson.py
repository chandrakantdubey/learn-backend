import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import io
import json


def call(app, method, path, body=None, content_type="application/json", raw=None, length=None):
    data = raw if raw is not None else (json.dumps(body).encode() if body is not None else b"")
    environ = {
        "REQUEST_METHOD": method,
        "PATH_INFO": path,
        "CONTENT_TYPE": content_type if (body is not None or raw is not None) else "",
        "CONTENT_LENGTH": str(len(data) if length is None else length),
        "wsgi.input": io.BytesIO(data),
    }
    captured = {}

    def start_response(status, headers, exc_info=None):
        captured["status"], captured["headers"] = status, dict(headers)

    payload = b"".join(app(environ, start_response))
    return captured["status"], captured["headers"], json.loads(payload)


class ApiTest(unittest.TestCase):
    def setUp(self):
        self.app = lesson.make_app()

    def test_create_and_fetch(self):
        status, headers, note = call(self.app, "POST", "/notes", {"title": "  Hello ", "body": "world"})
        self.assertEqual(status, "201 Created")
        self.assertEqual(note, {"id": "1", "title": "Hello", "body": "world"})
        self.assertEqual(headers["Location"], "/notes/1")
        self.assertEqual(headers["Content-Type"], "application/json")
        status, _, fetched = call(self.app, "GET", "/notes/1")
        self.assertEqual((status, fetched), ("200 OK", note))

    def test_list_in_creation_order_and_default_body(self):
        call(self.app, "POST", "/notes", {"title": "a"})
        call(self.app, "POST", "/notes", {"title": "b"})
        status, _, data = call(self.app, "GET", "/notes")
        self.assertEqual(status, "200 OK")
        self.assertEqual([(n["id"], n["title"], n["body"]) for n in data["items"]], [("1", "a", ""), ("2", "b", "")])

    def test_media_type(self):
        status, _, err = call(self.app, "POST", "/notes", {"title": "a"}, content_type="text/plain")
        self.assertEqual((status, err), ("415 Unsupported Media Type", {"error": {"code": "unsupported_media_type"}}))
        status, _, _ = call(self.app, "POST", "/notes", {"title": "a"}, content_type="application/json; charset=utf-8")
        self.assertEqual(status, "201 Created")

    def test_payload_limits(self):
        big = {"title": "x" * 5000}
        status, _, err = call(self.app, "POST", "/notes", big)
        self.assertEqual((status, err["error"]["code"]), ("413 Payload Too Large", "payload_too_large"))
        status, _, _ = call(self.app, "POST", "/notes", raw=b"{" + b" " * 5000 + b"}", length=2)
        self.assertEqual(status, "413 Payload Too Large")

    def test_invalid_json(self):
        for raw in (b"{nope", b"[1, 2]", b'"text"', b""):
            status, _, err = call(self.app, "POST", "/notes", raw=raw)
            self.assertEqual((status, err), ("400 Bad Request", {"error": {"code": "invalid_json"}}), raw)

    def test_validation(self):
        cases = [
            ({}, {"title": "required"}),
            ({"title": "   "}, {"title": "required"}),
            ({"title": 5}, {"title": "invalid"}),
            ({"title": "x" * 101}, {"title": "too_long"}),
            ({"title": "ok", "body": 1}, {"body": "invalid"}),
            ({"title": "ok", "body": "y" * 1001}, {"body": "too_long"}),
            ({"body": 1}, {"title": "required", "body": "invalid"}),
        ]
        for body, details in cases:
            status, _, err = call(self.app, "POST", "/notes", body)
            self.assertEqual(status, "422 Unprocessable Entity", body)
            self.assertEqual(err, {"error": {"code": "validation_failed", "details": details}}, body)
        self.assertEqual(call(self.app, "GET", "/notes")[2], {"items": []})

    def test_not_found(self):
        for path in ("/nope", "/notes/99", "/notes/1/extra"):
            status, _, err = call(self.app, "GET", path)
            self.assertEqual((status, err), ("404 Not Found", {"error": {"code": "not_found"}}), path)

    def test_method_not_allowed(self):
        status, headers, err = call(self.app, "DELETE", "/notes")
        self.assertEqual((status, headers["Allow"], err["error"]["code"]), ("405 Method Not Allowed", "GET, POST", "method_not_allowed"))
        call(self.app, "POST", "/notes", {"title": "a"})
        status, headers, _ = call(self.app, "PUT", "/notes/1", {"title": "b"})
        self.assertEqual((status, headers["Allow"]), ("405 Method Not Allowed", "GET"))


if __name__ == "__main__":
    unittest.main()
