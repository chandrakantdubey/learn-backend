"""SaaS auth service: one JSON HTTP service on http.server and sqlite3."""

import base64
import hashlib
import hmac
import json
import math
import re
import secrets as _secrets
import struct
import threading
import time
import urllib.parse
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ACCESS_TTL_S = 900
REFRESH_TTL_MS = 30 * 24 * 3600 * 1000
VERIFY_TTL_MS = 24 * 3600 * 1000
RESET_TTL_MS = 3600 * 1000
LOCK_AFTER = 5
LOCK_MS = 15 * 60 * 1000
MAX_BODY = 100 * 1024
SCRYPT_MAXMEM = 256 * 1024 * 1024

UNSET = object()


# ------------------------------------------------------------------ TOTP primitives

_B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"


def base32_encode(data: bytes) -> str:
    bits = 0
    value = 0
    out = []
    for byte in data:
        value = ((value << 8) | byte) & 0xFFFFFFFF
        bits += 8
        while bits >= 5:
            out.append(_B32[(value >> (bits - 5)) & 31])
            bits -= 5
    if bits > 0:
        out.append(_B32[(value << (5 - bits)) & 31])
    return "".join(out)


def base32_decode(text: str) -> bytes:
    clean = re.sub(r"[\s=]", "", text).upper()
    bits = 0
    value = 0
    out = bytearray()
    for ch in clean:
        idx = _B32.find(ch)
        if idx == -1:
            raise ValueError(f"invalid base32 character {ch!r}")
        value = ((value << 5) | idx) & 0xFFFFFFFF
        bits += 5
        if bits >= 8:
            out.append((value >> (bits - 8)) & 255)
            bits -= 8
    return bytes(out)


def hotp(secret: bytes, counter: int, digits: int = 6) -> str:
    mac = hmac.new(secret, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = mac[-1] & 0x0F
    code = struct.unpack(">I", mac[offset:offset + 4])[0] & 0x7FFFFFFF
    return str(code % 10 ** digits).zfill(digits)


def totp(secret: bytes, time_ms: int, step: int = 30, digits: int = 6) -> str:
    return hotp(secret, math.floor(time_ms / 1000 / step), digits)


# ------------------------------------------------------------------ helpers


class HttpError(Exception):
    def __init__(self, status, code, message=None, headers=None):
        super().__init__(message or code)
        self.status = status
        self.code = code
        self.message = message or code
        self.headers = headers or {}


def _sha256(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _random_token(nbytes=32):
    return _secrets.token_urlsafe(nbytes)


def _b64(value):
    raw = value.encode() if isinstance(value, str) else json.dumps(value, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _b64decode(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _encode_uri_component(text):
    return urllib.parse.quote(text, safe="-_.!~*'()")


def _get(body, key, default=UNSET):
    if isinstance(body, dict) and key in body:
        return body[key]
    return default


def _is_number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


SCHEMA = """
CREATE TABLE users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0, failed_attempts INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0,
  totp_secret TEXT, totp_enabled INTEGER NOT NULL DEFAULT 0, totp_last_step INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE TABLE tokens (
  hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL CHECK (kind IN ('verify', 'reset')),
  expires_at INTEGER NOT NULL, used_at INTEGER
);
CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL, revoked_at INTEGER);
CREATE TABLE refresh_tokens (
  hash TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id), expires_at INTEGER NOT NULL, used_at INTEGER
);
CREATE TABLE orgs (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE memberships (
  org_id TEXT NOT NULL REFERENCES orgs(id), user_id TEXT NOT NULL REFERENCES users(id),
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member')), PRIMARY KEY (org_id, user_id)
);
CREATE TABLE api_keys (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, prefix TEXT NOT NULL,
  hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, last_used_at INTEGER, revoked_at INTEGER
);
"""

_EMAIL_RE = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")
_TOTP_RE = re.compile(r"[0-9]{6}")
_BEARER_RE = re.compile(r"Bearer (\S+)")


def _normalize_email(value):
    return value.strip().lower() if isinstance(value, str) else ""


def _valid_email(email):
    return len(email) <= 254 and _EMAIL_RE.fullmatch(email) is not None


def _check_password(password):
    if not isinstance(password, str) or len(password) < 10 or len(password) > 128:
        raise HttpError(400, "validation_failed", "password must be 10-128 characters")


def _check_name(name):
    if not isinstance(name, str) or len(name) == 0 or len(name) > 100:
        raise HttpError(400, "validation_failed", "name must be 1-100 characters")


# ------------------------------------------------------------------ app


class Request:
    def __init__(self, method, path, headers, body, params=None):
        self.method = method
        self.path = path
        self.headers = headers
        self.body = body
        self.params = params or {}


class App:
    """Holds the service state. Call make_server() to get an http.server."""

    def __init__(self, db, mailer, now, secret, password_cost, base_url, app_name):
        self.db = db
        self.mailer = mailer
        self.now = now
        self.secret = secret.encode() if isinstance(secret, str) else bytes(secret)
        self.password_cost = password_cost
        self.base_url = base_url
        self.app_name = app_name
        self.lock = threading.RLock()
        db.isolation_level = None  # explicit BEGIN/COMMIT below
        db.execute("PRAGMA foreign_keys = ON")
        db.executescript(SCHEMA)
        self.dummy_hash = self.hash_password(_random_token())
        self.routes = []
        self._register_routes()

    # ---- passwords
    def hash_password(self, password):
        salt = _secrets.token_bytes(16)
        digest = hashlib.scrypt(password.encode(), salt=salt, n=self.password_cost, r=8, p=1, maxmem=SCRYPT_MAXMEM, dklen=32)
        b = lambda x: base64.b64encode(x).decode()
        return f"scrypt${self.password_cost}$8$1${b(salt)}${b(digest)}"

    def verify_password(self, password, stored):
        _, n, r, p, salt, digest = stored.split("$")
        expected = base64.b64decode(digest)
        actual = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt), n=int(n), r=int(r), p=int(p), maxmem=SCRYPT_MAXMEM, dklen=len(expected))
        return hmac.compare_digest(actual, expected)

    # ---- database helpers
    def q(self, sql, *args):
        return self.db.execute(sql, args)

    def one(self, sql, *args):
        return self.db.execute(sql, args).fetchone()

    def transaction(self, fn):
        self.db.execute("BEGIN IMMEDIATE")
        try:
            result = fn()
        except BaseException:
            self.db.execute("ROLLBACK")
            raise
        self.db.execute("COMMIT")
        return result

    # ---- jwt
    def _sign(self, signing_input):
        mac = hmac.new(self.secret, signing_input.encode(), hashlib.sha256).digest()
        return base64.urlsafe_b64encode(mac).rstrip(b"=").decode()

    def sign_access(self, user_id, sid):
        iat = self.now() // 1000
        head = _b64({"alg": "HS256", "typ": "JWT"})
        body = _b64({"sub": user_id, "sid": sid, "typ": "access", "iat": iat, "exp": iat + ACCESS_TTL_S})
        return f"{head}.{body}.{self._sign(head + '.' + body)}"

    def verify_access(self, token):
        parts = token.split(".")
        if len(parts) != 3:
            return None
        try:
            header = json.loads(_b64decode(parts[0]))
            if not isinstance(header, dict) or header.get("alg") != "HS256":
                return None
            if not hmac.compare_digest(self._sign(f"{parts[0]}.{parts[1]}").encode(), parts[2].encode()):
                return None
            claims = json.loads(_b64decode(parts[1]))
        except (ValueError, UnicodeError):
            return None
        if not isinstance(claims, dict) or claims.get("typ") != "access" or not _is_number(claims.get("exp")):
            return None
        if self.now() >= claims["exp"] * 1000:
            return None
        return claims

    # ---- sessions
    def create_session(self, user_id):
        sid = str(uuid.uuid4())
        self.q("INSERT INTO sessions (id, user_id, created_at) VALUES (?, ?, ?)", sid, user_id, self.now())
        return self.issue_pair(user_id, sid)

    def issue_pair(self, user_id, sid):
        refresh = f"rt_{_random_token()}"
        self.q("INSERT INTO refresh_tokens (hash, session_id, expires_at) VALUES (?, ?, ?)", _sha256(refresh), sid, self.now() + REFRESH_TTL_MS)
        return {"accessToken": self.sign_access(user_id, sid), "refreshToken": refresh, "tokenType": "Bearer", "expiresIn": ACCESS_TTL_S}

    # ---- auth
    def authenticate(self, req, access_only=False):
        m = _BEARER_RE.fullmatch((req.headers.get("Authorization") or "").strip())
        if not m:
            raise HttpError(401, "unauthenticated", "Missing or malformed credentials")
        credential = m.group(1)
        if credential.startswith("sk_"):
            if access_only:
                raise HttpError(401, "unauthenticated", "This endpoint requires an access token")
            key = self.one("SELECT id, user_id FROM api_keys WHERE hash = ? AND revoked_at IS NULL", _sha256(credential))
            if not key:
                raise HttpError(401, "unauthenticated", "Invalid API key")
            self.q("UPDATE api_keys SET last_used_at = ? WHERE id = ?", self.now(), key[0])
            return key[1], None
        claims = self.verify_access(credential)
        if not claims:
            raise HttpError(401, "unauthenticated", "Invalid or expired token")
        sid = claims.get("sid")
        if not isinstance(sid, str) or not isinstance(claims.get("sub"), str):
            raise HttpError(401, "unauthenticated", "Invalid or expired token")
        if not self.one("SELECT 1 FROM sessions WHERE id = ? AND revoked_at IS NULL", sid):
            raise HttpError(401, "unauthenticated", "Session has ended")
        return claims["sub"], sid

    # ---- tokens
    def issue_token(self, user_id, kind, ttl):
        token = _random_token()
        self.q("UPDATE tokens SET used_at = ? WHERE user_id = ? AND kind = ? AND used_at IS NULL", self.now(), user_id, kind)
        self.q("INSERT INTO tokens (hash, user_id, kind, expires_at) VALUES (?, ?, ?, ?)", _sha256(token), user_id, kind, self.now() + ttl)
        return token

    def find_token(self, token, kind):
        if not isinstance(token, str):
            return None
        return self.one("SELECT hash, user_id FROM tokens WHERE hash = ? AND kind = ? AND used_at IS NULL AND expires_at > ?", _sha256(token), kind, self.now())

    def send_mail(self, to, subject, text):
        try:
            self.mailer.send(to, subject, text)
        except Exception:
            pass  # delivery problems must not break the request

    def verify_totp(self, secret_text, last_step, code):
        """Return the accepted step or None."""
        if not isinstance(code, str) or not _TOTP_RE.fullmatch(code) or not secret_text:
            return None
        secret_bytes = base32_decode(secret_text)
        current = self.now() // 1000 // 30
        for delta in (0, -1, 1):
            step = current + delta
            if step <= last_step:
                continue
            if hmac.compare_digest(hotp(secret_bytes, step).encode(), code.encode()):
                return step
        return None

    def role_of(self, org_id, user_id):
        row = self.one("SELECT role FROM memberships WHERE org_id = ? AND user_id = ?", org_id, user_id)
        return row[0] if row else None

    def orgs_of(self, user_id):
        rows = self.q("SELECT o.id, o.name, m.role FROM memberships m JOIN orgs o ON o.id = m.org_id WHERE m.user_id = ? ORDER BY o.created_at, o.id", user_id).fetchall()
        return [{"id": r[0], "name": r[1], "role": r[2]} for r in rows]

    # ---- routes
    def route(self, method, pattern):
        regex = re.compile("^" + re.sub(r":(\w+)", r"(?P<\1>[^/]+)", pattern) + "$")

        def decorator(fn):
            self.routes.append((method, regex, fn))
            return fn

        return decorator

    def _register_routes(self):
        route = self.route
        app = self

        @route("POST", "/signup")
        def signup(req):
            body = req.body
            email = _normalize_email(_get(body, "email"))
            if not _valid_email(email):
                raise HttpError(400, "validation_failed", "a valid email is required")
            password = _get(body, "password", None)
            _check_password(password)
            org_name = _get(body, "orgName")
            if org_name is not UNSET and (not isinstance(org_name, str) or len(org_name) == 0 or len(org_name) > 100):
                raise HttpError(400, "validation_failed", "orgName must be 1-100 characters")
            if app.one("SELECT 1 FROM users WHERE email = ?", email):
                raise HttpError(409, "email_taken", "That email is already registered")
            password_hash = app.hash_password(password)
            user_id = str(uuid.uuid4())
            org_id = str(uuid.uuid4())

            def create():
                app.q("INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)", user_id, email, password_hash, app.now())
                app.q("INSERT INTO orgs (id, name, created_at) VALUES (?, ?, ?)", org_id, email.split("@")[0] + "'s workspace" if org_name is UNSET else org_name, app.now())
                app.q("INSERT INTO memberships (org_id, user_id, role) VALUES (?, ?, 'owner')", org_id, user_id)
                return app.issue_token(user_id, "verify", VERIFY_TTL_MS)

            token = app.transaction(create)
            app.send_mail(email, "Verify your email", f"Welcome to {app.app_name}. Confirm your address: {app.base_url}/verify-email?token={token}")
            return 201, {"userId": user_id, "orgId": org_id}

        @route("POST", "/verify-email")
        def verify_email(req):
            row = app.find_token(_get(req.body, "token", None), "verify")
            if not row:
                raise HttpError(400, "invalid_token", "The token is invalid or expired")

            def apply():
                app.q("UPDATE tokens SET used_at = ? WHERE hash = ?", app.now(), row[0])
                app.q("UPDATE users SET email_verified = 1 WHERE id = ?", row[1])

            app.transaction(apply)
            return 200, {"verified": True}

        @route("POST", "/verify-email/resend")
        def resend(req):
            user = app.one("SELECT id, email, email_verified FROM users WHERE email = ?", _normalize_email(_get(req.body, "email")))
            if user and not user[2]:
                token = app.issue_token(user[0], "verify", VERIFY_TTL_MS)
                app.send_mail(user[1], "Verify your email", f"Confirm your address: {app.base_url}/verify-email?token={token}")
            return 202, {"status": "ok"}

        @route("POST", "/login")
        def login(req):
            body = req.body
            email = _normalize_email(_get(body, "email"))
            password = _get(body, "password", None)
            user = None
            if isinstance(password, str) and email:
                user = app.one("SELECT id, password_hash, email_verified, failed_attempts, locked_until, totp_secret, totp_enabled, totp_last_step FROM users WHERE email = ?", email)
            if user and user[4] > app.now():
                retry = math.ceil((user[4] - app.now()) / 1000)
                raise HttpError(429, "account_locked", "Too many failed attempts. Try again later.", {"Retry-After": str(retry)})
            password_ok = isinstance(password, str) and app.verify_password(password, user[1] if user else app.dummy_hash)

            def record_failure():
                if not user:
                    return
                attempts = user[3] + 1
                if attempts >= LOCK_AFTER:
                    app.q("UPDATE users SET failed_attempts = 0, locked_until = ? WHERE id = ?", app.now() + LOCK_MS, user[0])
                else:
                    app.q("UPDATE users SET failed_attempts = ? WHERE id = ?", attempts, user[0])

            if not user or not password_ok:
                record_failure()
                raise HttpError(401, "invalid_credentials", "Invalid email or password")
            if not user[2]:
                raise HttpError(403, "email_not_verified", "Verify your email before logging in")
            if user[6]:
                code = _get(body, "totp")
                if code is UNSET:
                    raise HttpError(401, "totp_required", "A one-time code is required")
                step = app.verify_totp(user[5], user[7], code)
                if step is None:
                    record_failure()
                    raise HttpError(401, "invalid_totp", "Invalid one-time code")
                app.q("UPDATE users SET totp_last_step = ? WHERE id = ?", step, user[0])
            app.q("UPDATE users SET failed_attempts = 0 WHERE id = ?", user[0])
            return 200, app.create_session(user[0])

        @route("POST", "/token/refresh")
        def refresh(req):
            token = _get(req.body, "refreshToken", None)
            token = token if isinstance(token, str) else ""
            row = app.one("SELECT r.hash, r.session_id, r.expires_at, r.used_at, s.user_id, s.revoked_at FROM refresh_tokens r JOIN sessions s ON s.id = r.session_id WHERE r.hash = ?", _sha256(token))
            if not row:
                raise HttpError(401, "invalid_refresh_token", "Unknown refresh token")
            h, session_id, expires_at, used_at, user_id, revoked_at = row
            if revoked_at is not None:
                raise HttpError(401, "invalid_refresh_token", "Session has ended")
            if used_at is not None:
                app.q("UPDATE sessions SET revoked_at = ? WHERE id = ?", app.now(), session_id)
                raise HttpError(401, "refresh_reuse_detected", "Refresh token reuse detected; the session was revoked")
            if expires_at <= app.now():
                raise HttpError(401, "invalid_refresh_token", "Refresh token expired")

            def rotate():
                app.q("UPDATE refresh_tokens SET used_at = ? WHERE hash = ?", app.now(), h)
                return app.issue_pair(user_id, session_id)

            return 200, app.transaction(rotate)

        @route("POST", "/logout")
        def logout(req):
            _, sid = app.authenticate(req, access_only=True)
            app.q("UPDATE sessions SET revoked_at = ? WHERE id = ?", app.now(), sid)
            return 204, None

        @route("POST", "/password/forgot")
        def forgot(req):
            user = app.one("SELECT id, email FROM users WHERE email = ?", _normalize_email(_get(req.body, "email")))
            if user:
                token = app.issue_token(user[0], "reset", RESET_TTL_MS)
                app.send_mail(user[1], "Reset your password", f"Reset it here: {app.base_url}/reset-password?token={token}")
            return 202, {"status": "ok"}

        @route("POST", "/password/reset")
        def reset(req):
            password = _get(req.body, "password", None)
            _check_password(password)
            row = app.find_token(_get(req.body, "token", None), "reset")
            if not row:
                raise HttpError(400, "invalid_token", "The token is invalid or expired")
            password_hash = app.hash_password(password)

            def apply():
                cur = app.q("UPDATE tokens SET used_at = ? WHERE hash = ? AND used_at IS NULL", app.now(), row[0])
                if cur.rowcount != 1:
                    raise HttpError(400, "invalid_token", "The token is invalid or expired")
                app.q("UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = 0, email_verified = 1 WHERE id = ?", password_hash, row[1])
                app.q("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL", app.now(), row[1])

            app.transaction(apply)
            return 200, {"reset": True}

        @route("GET", "/me")
        def me(req):
            user_id, _ = app.authenticate(req)
            u = app.one("SELECT id, email, email_verified, totp_enabled FROM users WHERE id = ?", user_id)
            return 200, {"id": u[0], "email": u[1], "emailVerified": bool(u[2]), "totpEnabled": bool(u[3]), "orgs": app.orgs_of(user_id)}

        @route("POST", "/2fa/setup")
        def setup_2fa(req):
            user_id, _ = app.authenticate(req, access_only=True)
            email, enabled = app.one("SELECT email, totp_enabled FROM users WHERE id = ?", user_id)
            if enabled:
                raise HttpError(409, "already_enabled", "Two-factor authentication is already enabled")
            secret_text = base32_encode(_secrets.token_bytes(20))
            app.q("UPDATE users SET totp_secret = ?, totp_last_step = 0 WHERE id = ?", secret_text, user_id)
            label = f"{_encode_uri_component(app.app_name)}:{_encode_uri_component(email)}"
            return 200, {"secret": secret_text, "otpauthUrl": f"otpauth://totp/{label}?secret={secret_text}&issuer={_encode_uri_component(app.app_name)}"}

        @route("POST", "/2fa/enable")
        def enable_2fa(req):
            user_id, _ = app.authenticate(req, access_only=True)
            secret_text, enabled, last_step = app.one("SELECT totp_secret, totp_enabled, totp_last_step FROM users WHERE id = ?", user_id)
            step = None if enabled else app.verify_totp(secret_text, last_step, _get(req.body, "code"))
            if step is None:
                raise HttpError(400, "invalid_totp", "Invalid one-time code")
            app.q("UPDATE users SET totp_enabled = 1, totp_last_step = ? WHERE id = ?", step, user_id)
            return 200, {"enabled": True}

        @route("POST", "/2fa/disable")
        def disable_2fa(req):
            user_id, _ = app.authenticate(req, access_only=True)
            password_hash, secret_text, enabled, last_step = app.one("SELECT password_hash, totp_secret, totp_enabled, totp_last_step FROM users WHERE id = ?", user_id)
            password = _get(req.body, "password")
            if not isinstance(password, str) or not app.verify_password(password, password_hash):
                raise HttpError(401, "invalid_credentials", "Invalid password")
            step = app.verify_totp(secret_text, last_step, _get(req.body, "code")) if enabled else None
            if step is None:
                raise HttpError(400, "invalid_totp", "Invalid one-time code")
            app.q("UPDATE users SET totp_enabled = 0, totp_secret = NULL, totp_last_step = 0 WHERE id = ?", user_id)
            return 200, {"enabled": False}

        @route("POST", "/api-keys")
        def create_key(req):
            user_id, _ = app.authenticate(req, access_only=True)
            name = _get(req.body, "name")
            _check_name(name)
            prefix = _secrets.token_hex(4)
            key = f"sk_live_{prefix}_{_random_token()}"
            key_id = str(uuid.uuid4())
            app.q("INSERT INTO api_keys (id, user_id, name, prefix, hash, created_at) VALUES (?, ?, ?, ?, ?, ?)", key_id, user_id, name, prefix, _sha256(key), app.now())
            return 201, {"id": key_id, "name": name, "prefix": prefix, "key": key}

        @route("GET", "/api-keys")
        def list_keys(req):
            user_id, _ = app.authenticate(req, access_only=True)
            rows = app.q("SELECT id, name, prefix, created_at, last_used_at FROM api_keys WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at, id", user_id).fetchall()
            return 200, {"data": [{"id": r[0], "name": r[1], "prefix": r[2], "createdAt": r[3], "lastUsedAt": r[4]} for r in rows]}

        @route("DELETE", "/api-keys/:id")
        def delete_key(req):
            user_id, _ = app.authenticate(req, access_only=True)
            cur = app.q("UPDATE api_keys SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL", app.now(), req.params["id"], user_id)
            if cur.rowcount == 0:
                raise HttpError(404, "not_found", "No such API key")
            return 204, None

        @route("GET", "/orgs")
        def list_orgs(req):
            user_id, _ = app.authenticate(req)
            return 200, {"data": app.orgs_of(user_id)}

        @route("POST", "/orgs")
        def create_org(req):
            user_id, _ = app.authenticate(req)
            name = _get(req.body, "name")
            _check_name(name)
            org_id = str(uuid.uuid4())

            def create():
                app.q("INSERT INTO orgs (id, name, created_at) VALUES (?, ?, ?)", org_id, name, app.now())
                app.q("INSERT INTO memberships (org_id, user_id, role) VALUES (?, ?, 'owner')", org_id, user_id)

            app.transaction(create)
            return 201, {"id": org_id, "name": name, "role": "owner"}

        def member_of(req):
            user_id, _ = app.authenticate(req)
            role = app.role_of(req.params["id"], user_id)
            if not role:
                raise HttpError(404, "not_found", "No such organization")
            return user_id, role

        @route("GET", "/orgs/:id/members")
        def list_members(req):
            member_of(req)
            rows = app.q("SELECT m.user_id, u.email, m.role FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.org_id = ? ORDER BY u.email", req.params["id"]).fetchall()
            return 200, {"data": [{"userId": r[0], "email": r[1], "role": r[2]} for r in rows]}

        @route("POST", "/orgs/:id/members")
        def add_member(req):
            _, role = member_of(req)
            if role == "member":
                raise HttpError(403, "forbidden", "Only owners and admins can add members")
            wanted = _get(req.body, "role", None)
            if wanted is None:
                wanted = "member"
            if not isinstance(wanted, str) or wanted not in ("member", "admin"):
                raise HttpError(400, "validation_failed", "role must be member or admin")
            if wanted == "admin" and role != "owner":
                raise HttpError(403, "forbidden", "Only the owner can add admins")
            target = app.one("SELECT id FROM users WHERE email = ?", _normalize_email(_get(req.body, "email")))
            if not target:
                raise HttpError(404, "user_not_found", "No user with that email")
            if app.role_of(req.params["id"], target[0]):
                raise HttpError(409, "already_member", "Already a member")
            app.q("INSERT INTO memberships (org_id, user_id, role) VALUES (?, ?, ?)", req.params["id"], target[0], wanted)
            return 201, {"userId": target[0], "role": wanted}

        @route("PATCH", "/orgs/:id/members/:userId")
        def change_role(req):
            _, role = member_of(req)
            if role != "owner":
                raise HttpError(403, "forbidden", "Only the owner can change roles")
            target_role = app.role_of(req.params["id"], req.params["userId"])
            if not target_role:
                raise HttpError(404, "not_found", "No such member")
            if target_role == "owner":
                raise HttpError(400, "cannot_change_owner", "The owner's role cannot be changed")
            wanted = _get(req.body, "role", None)
            if not isinstance(wanted, str) or wanted not in ("member", "admin"):
                raise HttpError(400, "validation_failed", "role must be member or admin")
            app.q("UPDATE memberships SET role = ? WHERE org_id = ? AND user_id = ?", wanted, req.params["id"], req.params["userId"])
            return 200, {"userId": req.params["userId"], "role": wanted}

        @route("DELETE", "/orgs/:id/members/:userId")
        def remove_member(req):
            user_id, role = member_of(req)
            target_role = app.role_of(req.params["id"], req.params["userId"])
            if not target_role:
                raise HttpError(404, "not_found", "No such member")
            if req.params["userId"] == user_id:
                if role == "owner":
                    raise HttpError(400, "owner_cannot_leave", "The owner cannot leave the organization")
            else:
                if role == "member":
                    raise HttpError(403, "forbidden", "Only owners and admins can remove members")
                if target_role == "owner" or (target_role == "admin" and role != "owner"):
                    raise HttpError(403, "forbidden", "Not allowed to remove that member")
            app.q("DELETE FROM memberships WHERE org_id = ? AND user_id = ?", req.params["id"], req.params["userId"])
            return 204, None

    # ---- dispatch (no sockets: usable directly)
    def handle(self, method, raw_path, headers, read_body):
        """Return (status, headers, payload bytes). read_body() returns bytes or raises HttpError."""
        try:
            path = urllib.parse.urlsplit(raw_path).path
            candidates = [(m, rx.match(path), fn) for m, rx, fn in self.routes]
            candidates = [c for c in candidates if c[1]]
            if not candidates:
                raise HttpError(404, "not_found", "No such route")
            hit = next((c for c in candidates if c[0] == method), None)
            if hit is None:
                raise HttpError(405, "method_not_allowed", "Method not allowed", {"Allow": ", ".join(c[0] for c in candidates)})
            body = None
            if method in ("POST", "PUT", "PATCH"):
                raw = read_body()
                if raw:
                    try:
                        body = json.loads(raw.decode("utf-8"))
                    except ValueError:
                        raise HttpError(400, "invalid_json", "Body must be valid JSON")
            req = Request(method, path, headers, body, hit[1].groupdict())
            with self.lock:
                status, payload = hit[2](req)
            out_headers = {}
        except HttpError as err:
            status, payload, out_headers = err.status, {"error": {"code": err.code, "message": err.message}}, err.headers
        except Exception:  # unexpected: never leak internals
            status, payload, out_headers = 500, {"error": {"code": "internal", "message": "Internal Server Error"}}, {}
        data = b"" if payload is None else json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode()
        return status, out_headers, data

    def make_server(self, host="127.0.0.1", port=0):
        app = self

        class Handler(BaseHTTPRequestHandler):
            server_version = "auth-service"

            def log_message(self, *args):
                pass

            def _read_body(self):
                length = int(self.headers.get("Content-Length") or 0)
                if length > 16 * MAX_BODY:
                    self.close_connection = True
                    raise HttpError(413, "payload_too_large", "Request body too large")
                data = self.rfile.read(length) if length else b""
                if len(data) > MAX_BODY:
                    raise HttpError(413, "payload_too_large", "Request body too large")
                return data

            def _serve(self):
                status, extra, data = app.handle(self.command, self.path, self.headers, self._read_body)
                self.send_response(status)
                if data:
                    self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                if status != 204:
                    self.send_header("Content-Length", str(len(data)))
                for k, v in extra.items():
                    self.send_header(k, v)
                self.end_headers()
                if data and self.command != "HEAD":
                    self.wfile.write(data)

            do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = do_HEAD = do_OPTIONS = _serve

        server = ThreadingHTTPServer((host, port), Handler)
        server.daemon_threads = True
        return server


def create_app(db, mailer, now=None, secret="", password_cost=16384, base_url="https://app.example.com", app_name="Acme"):
    """db is an empty sqlite3.Connection (opened with check_same_thread=False).
    mailer.send(to, subject, text) delivers email. now() returns milliseconds."""
    if now is None:
        now = lambda: int(time.time() * 1000)
    return App(db, mailer, now, secret, password_cost, base_url, app_name)
