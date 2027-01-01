"""Reservation API: inventory that cannot be oversold. See ../README.md for the contract."""

import base64
import hashlib
import json
import re
import sqlite3
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qsl, urlsplit

MAX_BODY = 16 * 1024

MIGRATIONS = [
    """
    CREATE TABLE items (
      sku TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      total INTEGER NOT NULL CHECK (total >= 0),
      available INTEGER NOT NULL,
      CHECK (available >= 0 AND available <= total)
    );
    CREATE TABLE reservations (
      id INTEGER PRIMARY KEY,
      user_id TEXT NOT NULL,
      sku TEXT NOT NULL REFERENCES items(sku),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled'))
    );
    CREATE INDEX reservations_user ON reservations (user_id, id);
    CREATE TABLE idempotency_keys (
      user_id TEXT NOT NULL,
      key TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      reservation_id INTEGER NOT NULL REFERENCES reservations(id),
      PRIMARY KEY (user_id, key)
    );
    """,
]


class HttpError(Exception):
    def __init__(self, status, code, message, headers=None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message
        self.headers = headers or {}


def migrate(db):
    current = db.execute("PRAGMA user_version").fetchone()[0]
    for i, sql in enumerate(MIGRATIONS[current:]):
        db.execute("BEGIN IMMEDIATE")
        try:
            for statement in split_statements(sql):
                db.execute(statement)
            db.execute(f"PRAGMA user_version = {current + i + 1}")
            db.execute("COMMIT")
        except Exception:
            db.execute("ROLLBACK")
            raise


def split_statements(script):
    # sqlite3.Connection.executescript commits implicitly, so run statements one by one.
    parts, buf = [], ""
    for line in script.splitlines():
        buf += line + "\n"
        if sqlite3.complete_statement(buf):
            parts.append(buf.strip())
            buf = ""
    return parts


def encode_cursor(value):
    raw = json.dumps({"v": value}, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def decode_cursor(cursor, kind):
    try:
        if not re.fullmatch(r"[A-Za-z0-9_-]*", cursor):
            raise ValueError
        raw = base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4))
        value = json.loads(raw.decode("utf-8"))["v"]
        if isinstance(value, kind) and not isinstance(value, bool):
            return value
    except Exception:
        pass
    raise HttpError(400, "invalid_query", "after is not a valid cursor")


def page_params(query, after_kind):
    raw = query.get("limit")
    if raw is None:
        limit = 20
    elif re.fullmatch(r"[0-9]+", raw):
        limit = int(raw)
    else:
        limit = 0
    if limit < 1 or limit > 100:
        raise HttpError(400, "invalid_query", "limit must be an integer between 1 and 100")
    after = query.get("after")
    return limit, None if after is None else decode_cursor(after, after_kind)


def present(row):
    return {"id": row[0], "sku": row[1], "quantity": row[2], "status": row[3]}


def _reject_constant(name):
    raise ValueError(name)


def parse_json(raw):
    try:
        return json.loads(raw.decode("utf-8"), parse_constant=_reject_constant)
    except (ValueError, UnicodeDecodeError):
        raise HttpError(400, "validation_failed", "Body must be valid JSON")


def valid_quantity(value):
    if isinstance(value, bool):
        return None
    if isinstance(value, float) and value.is_integer():
        value = int(value)  # JSON 2.0 is an integer in JavaScript too
    if isinstance(value, int) and 1 <= value <= 10:
        return value
    return None


class App:
    def __init__(self, db, tokens):
        self.db = db
        self.tokens = tokens
        self.lock = threading.RLock()  # one connection shared by request threads
        db.isolation_level = None  # autocommit: transactions are explicit BEGIN/COMMIT
        db.execute("PRAGMA foreign_keys = ON")
        with self.lock:
            migrate(db)
        self.routes = [
            ("GET", re.compile(r"/healthz"), {"auth": False}, self._health),
            ("GET", re.compile(r"/v1/items"), {}, self._list_items),
            ("POST", re.compile(r"/v1/reservations"), {"body": True}, self._create),
            ("GET", re.compile(r"/v1/reservations"), {}, self._list_reservations),
            ("GET", re.compile(r"/v1/reservations/([0-9]+)"), {}, self._get_reservation),
            ("POST", re.compile(r"/v1/reservations/([0-9]+)/cancel"), {}, self._cancel),
        ]

    # ---- public

    def add_item(self, sku, name, quantity):
        with self.lock:
            self.db.execute("INSERT INTO items (sku, name, total, available) VALUES (?, ?, ?, ?)",
                            (sku, name, quantity, quantity))

    def make_server(self, host="127.0.0.1", port=0):
        app = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"
            timeout = 10

            def handle_request(self):
                app._serve(self)

            do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = do_HEAD = do_OPTIONS = handle_request

            def log_message(self, *args):
                pass

        class Server(ThreadingHTTPServer):
            daemon_threads = True
            request_queue_size = 128

        return Server((host, port), Handler)

    # ---- transaction helper

    def _transaction(self, fn):
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                result = fn()
                self.db.execute("COMMIT")
                return result
            except BaseException:
                self.db.execute("ROLLBACK")
                raise

    def _reservation(self, reservation_id, user):
        row = self.db.execute(
            "SELECT id, sku, quantity, status FROM reservations WHERE id = ? AND user_id = ?",
            (reservation_id, user)).fetchone()
        return row

    # ---- routes: each returns (status, body, headers)

    def _health(self, ctx):
        return 200, {"status": "ok"}, {}

    def _list_items(self, ctx):
        limit, after = page_params(ctx["query"], str)
        with self.lock:
            rows = self.db.execute(
                "SELECT sku, name, available FROM items WHERE sku > ? ORDER BY sku LIMIT ?",
                (after or "", limit + 1)).fetchall()
        data = [{"sku": r[0], "name": r[1], "available": r[2]} for r in rows[:limit]]
        cursor = encode_cursor(data[-1]["sku"]) if len(rows) > limit else None
        return 200, {"data": data, "nextCursor": cursor}, {}

    def _create(self, ctx):
        key = ctx["headers"].get("Idempotency-Key")
        if not key or len(key) > 200:
            raise HttpError(400, "idempotency_key_required", "Idempotency-Key header is required")
        body = ctx["body"]
        sku = body.get("sku") if isinstance(body, dict) else None
        quantity = valid_quantity(body.get("quantity")) if isinstance(body, dict) else None
        if not isinstance(sku, str) or sku == "" or quantity is None:
            raise HttpError(400, "validation_failed",
                            "sku must be a non-empty string and quantity an integer between 1 and 10")
        fingerprint = hashlib.sha256(json.dumps([sku, quantity]).encode()).hexdigest()
        user = ctx["user"]

        def work():
            prior = self.db.execute(
                "SELECT fingerprint, reservation_id FROM idempotency_keys WHERE user_id = ? AND key = ?",
                (user, key)).fetchone()
            if prior:
                if prior[0] != fingerprint:
                    raise HttpError(422, "idempotency_key_reuse",
                                    "Idempotency-Key was used with a different request")
                r = self._reservation(prior[1], user)
                return 201, present(r), {"Idempotent-Replay": "true", "Location": f"/v1/reservations/{r[0]}"}
            if not self.db.execute("SELECT 1 FROM items WHERE sku = ?", (sku,)).fetchone():
                raise HttpError(404, "item_not_found", f"No item {sku}")
            taken = self.db.execute(
                "UPDATE items SET available = available - ? WHERE sku = ? AND available >= ?",
                (quantity, sku, quantity)).rowcount
            if taken == 0:
                raise HttpError(409, "insufficient_stock", "Not enough stock")
            rid = self.db.execute("INSERT INTO reservations (user_id, sku, quantity) VALUES (?, ?, ?)",
                                  (user, sku, quantity)).lastrowid
            self.db.execute(
                "INSERT INTO idempotency_keys (user_id, key, fingerprint, reservation_id) VALUES (?, ?, ?, ?)",
                (user, key, fingerprint, rid))
            return (201, {"id": rid, "sku": sku, "quantity": quantity, "status": "active"},
                    {"Location": f"/v1/reservations/{rid}"})

        return self._transaction(work)

    def _list_reservations(self, ctx):
        limit, after = page_params(ctx["query"], int)
        with self.lock:
            rows = self.db.execute(
                "SELECT id, sku, quantity, status FROM reservations WHERE user_id = ? AND id > ? "
                "ORDER BY id LIMIT ?", (ctx["user"], after or 0, limit + 1)).fetchall()
        data = [present(r) for r in rows[:limit]]
        cursor = encode_cursor(data[-1]["id"]) if len(rows) > limit else None
        return 200, {"data": data, "nextCursor": cursor}, {}

    def _get_reservation(self, ctx, rid):
        with self.lock:
            row = self._reservation(int(rid), ctx["user"])
        if not row:
            raise HttpError(404, "not_found", "Reservation not found")
        return 200, present(row), {}

    def _cancel(self, ctx, rid):
        rid, user = int(rid), ctx["user"]

        def work():
            current = self._reservation(rid, user)
            if not current:
                raise HttpError(404, "not_found", "Reservation not found")
            changed = self.db.execute(
                "UPDATE reservations SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status = 'active'",
                (rid, user)).rowcount
            if changed == 1:
                self.db.execute("UPDATE items SET available = available + ? WHERE sku = ?",
                                (current[2], current[1]))
            return 200, present(self._reservation(rid, user)), {}

        return self._transaction(work)

    # ---- request handling

    def _authenticate(self, headers):
        match = re.fullmatch(r"Bearer (\S+)", headers.get("Authorization") or "")
        user = self.tokens.get(match.group(1)) if match else None
        if not user:
            raise HttpError(401, "unauthenticated", "Missing or invalid bearer token")
        return user

    def _read_json(self, handler):
        content_type = handler.headers.get("Content-Type") or ""
        if not re.match(r"application/json(\s*;|$)", content_type, re.IGNORECASE):
            raise HttpError(415, "unsupported_media_type", "Content-Type must be application/json")
        try:
            length = int(handler.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length > MAX_BODY:
            handler.close_connection = True
            self._drain(handler)
            raise HttpError(413, "payload_too_large", "Request body too large")
        handler.body_read = True
        return parse_json(handler.rfile.read(length) if length else b"")

    @staticmethod
    def _drain(handler):
        """Discard the unread request body so the client can read our answer."""
        try:
            remaining = min(int(handler.headers.get("Content-Length") or 0), 1 << 20)
        except ValueError:
            remaining = 0
        while remaining > 0:
            chunk = handler.rfile.read(min(remaining, 65536))
            if not chunk:
                break
            remaining -= len(chunk)
        handler.body_read = True

    def _serve(self, handler):
        handler.body_read = False
        try:
            parts = urlsplit(handler.path)
            candidates = [r for r in self.routes if r[1].fullmatch(parts.path)]
            if not candidates:
                raise HttpError(404, "not_found", "No such route")
            route = next((r for r in candidates if r[0] == handler.command), None)
            if route is None:
                raise HttpError(405, "method_not_allowed", f"{handler.command} not allowed",
                                {"Allow": ", ".join(r[0] for r in candidates)})
            _, pattern, options, fn = route
            ctx = {"headers": handler.headers, "query": dict(reversed(parse_qsl(parts.query, keep_blank_values=True))),
                   "user": None, "body": None}
            if options.get("auth") is not False:
                ctx["user"] = self._authenticate(handler.headers)
            if options.get("body"):
                ctx["body"] = self._read_json(handler)
            status, body, headers = fn(ctx, *pattern.fullmatch(parts.path).groups())
        except HttpError as err:
            status, headers = err.status, err.headers
            body = {"error": {"code": err.code, "message": err.message}}
        except Exception:
            status, headers = 500, {}
            body = {"error": {"code": "internal", "message": "Internal Server Error"}}
        if not handler.body_read:
            self._drain(handler)
        payload = json.dumps(body).encode()
        handler.send_response(status)
        handler.send_header("Content-Type", "application/json; charset=utf-8")
        handler.send_header("Content-Length", str(len(payload)))
        for name, value in headers.items():
            handler.send_header(name, value)
        if handler.close_connection:
            handler.send_header("Connection", "close")
        handler.end_headers()
        if handler.command != "HEAD":
            handler.wfile.write(payload)


def create_app(db, tokens):
    """Create the schema on db and return an App. See README.md for the contract."""
    return App(db, tokens)
