import json

REASONS = {200: "OK", 201: "Created", 400: "Bad Request", 404: "Not Found", 405: "Method Not Allowed",
           413: "Payload Too Large", 415: "Unsupported Media Type", 422: "Unprocessable Entity"}
MAX_BODY = 4096


def make_app():
    notes = []

    def respond(start_response, status, payload, headers=()):
        body = json.dumps(payload).encode()
        start_response(f"{status} {REASONS[status]}", [("Content-Type", "application/json"), ("Content-Length", str(len(body))), *headers])
        return [body]

    def error(start_response, status, code, extra=None, headers=()):
        payload = {"error": {"code": code, **(extra or {})}}
        return respond(start_response, status, payload, headers)

    def create(environ, start_response):
        if not environ.get("CONTENT_TYPE", "").startswith("application/json"):
            return error(start_response, 415, "unsupported_media_type")
        try:
            declared = int(environ.get("CONTENT_LENGTH") or 0)
        except ValueError:
            declared = 0
        if declared > MAX_BODY:
            return error(start_response, 413, "payload_too_large")
        raw = environ["wsgi.input"].read(MAX_BODY + 1)
        if len(raw) > MAX_BODY:
            return error(start_response, 413, "payload_too_large")
        try:
            data = json.loads(raw)
        except ValueError:
            return error(start_response, 400, "invalid_json")
        if not isinstance(data, dict):
            return error(start_response, 400, "invalid_json")
        details = {}
        title, body = data.get("title"), data.get("body", "")
        if not isinstance(title, str):
            details["title"] = "required" if title is None else "invalid"
        else:
            title = title.strip()
            if not title:
                details["title"] = "required"
            elif len(title) > 100:
                details["title"] = "too_long"
        if not isinstance(body, str):
            details["body"] = "invalid"
        elif len(body) > 1000:
            details["body"] = "too_long"
        if details:
            return error(start_response, 422, "validation_failed", {"details": details})
        note = {"id": str(len(notes) + 1), "title": title, "body": body}
        notes.append(note)
        return respond(start_response, 201, note, [("Location", f"/notes/{note['id']}")])

    def app(environ, start_response):
        method, path = environ["REQUEST_METHOD"], environ["PATH_INFO"].rstrip("/") or "/"
        if path == "/notes":
            if method == "POST":
                return create(environ, start_response)
            if method == "GET":
                return respond(start_response, 200, {"items": notes})
            return error(start_response, 405, "method_not_allowed", headers=[("Allow", "GET, POST")])
        if path.startswith("/notes/") and "/" not in path[len("/notes/"):]:
            if method != "GET":
                return error(start_response, 405, "method_not_allowed", headers=[("Allow", "GET")])
            for note in notes:
                if note["id"] == path[len("/notes/"):]:
                    return respond(start_response, 200, note)
        return error(start_response, 404, "not_found")

    return app
