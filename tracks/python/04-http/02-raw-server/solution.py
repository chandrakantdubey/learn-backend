import json
from http.server import BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlsplit

ROUTES = {"/health": "GET, HEAD", "/echo": "GET"}


def make_handler():
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            pass

        def send_json(self, status, payload, headers=(), body=True):
            data = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            for name, value in headers:
                self.send_header(name, value)
            self.end_headers()
            if body:
                self.wfile.write(data)

        def error(self, status, code, message, headers=()):
            self.send_json(status, {"error": {"code": code, "message": message}}, headers)

        def route(self, method):
            url = urlsplit(self.path)
            allow = ROUTES.get(url.path)
            if allow is None:
                return self.error(404, "not_found", f"no route for {url.path}")
            if method not in allow.split(", "):
                return self.error(405, "method_not_allowed", f"{method} not allowed", [("Allow", allow)])
            if url.path == "/health":
                return self.send_json(200, {"status": "ok"}, body=method != "HEAD")
            msg = parse_qs(url.query).get("msg")
            if not msg:
                return self.error(400, "missing_param", "msg is required")
            return self.send_json(200, {"msg": msg[0]})

        def do_GET(self):
            self.route("GET")

        def do_HEAD(self):
            self.route("HEAD")

        def do_POST(self):
            self.route("POST")

        def do_PUT(self):
            self.route("PUT")

        def do_DELETE(self):
            self.route("DELETE")

        def do_PATCH(self):
            self.route("PATCH")

    return Handler
