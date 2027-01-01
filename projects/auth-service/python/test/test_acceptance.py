import base64
import hashlib
import hmac
import http.client
import json
import os
import re
import sqlite3
import struct
import sys
import threading
import unittest

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))
import auth_service as m

SECRET = "test-secret-0123456789abcdef"
PASSWORD = "correct-horse-1"
START = 1704110400000  # 2024-01-01T12:00:00Z
MIN = 60_000
DAY = 24 * 60 * MIN


# ---- independent TOTP for the tests
def ref_base32_decode(text):
    alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
    bits = "".join(format(alphabet.index(c), "05b") for c in text.rstrip("="))
    return bytes(int(bits[i:i + 8], 2) for i in range(0, len(bits) - len(bits) % 8, 8))


def ref_totp(secret_b32, time_ms):
    counter = struct.pack(">Q", time_ms // 30_000)
    mac = hmac.new(ref_base32_decode(secret_b32), counter, hashlib.sha1).digest()
    o = mac[19] & 15
    return str((struct.unpack(">I", mac[o:o + 4])[0] & 0x7FFFFFFF) % 1_000_000).zfill(6)


def b64url(value):
    raw = value if isinstance(value, bytes) else json.dumps(value, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def b64url_json(text):
    return json.loads(base64.urlsafe_b64decode(text + "=" * (-len(text) % 4)))


def sign(head, body, key):
    signing = f"{b64url(head)}.{b64url(body)}"
    return signing + "." + b64url(hmac.new(key.encode(), signing.encode(), hashlib.sha256).digest())


class Response:
    def __init__(self, status, headers, text):
        self.status = status
        self.headers = headers
        self.text = text
        try:
            self.json = json.loads(text)
        except ValueError:
            self.json = None


class Mailer:
    def __init__(self):
        self.outbox = []

    def send(self, to, subject, text):
        self.outbox.append({"to": to, "subject": subject, "text": text})


class Person:
    """A registered and logged-in user that calls the API with its access token."""

    def __init__(self, ctx, email, ids, tokens):
        self.ctx = ctx
        self.email = email
        self.user_id = ids["userId"]
        self.org_id = ids["orgId"]
        self.access_token = tokens["accessToken"]
        self.refresh_token = tokens["refreshToken"]

    def call(self, method, path, body=None, token=None, headers=None):
        return self.ctx.call(method, path, body=body, token=token or self.access_token, headers=headers)


class Context:
    def __init__(self, case, **options):
        self.db = sqlite3.connect(":memory:", check_same_thread=False)
        case.addCleanup(self.db.close)
        self.mailer = Mailer()
        self.now_ms = START
        kwargs = dict(db=self.db, mailer=self.mailer, now=lambda: self.now_ms, secret=SECRET, password_cost=1024)
        kwargs.update(options)
        app = m.create_app(**kwargs)
        self.server = app.make_server("127.0.0.1", 0)
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True)
        self.thread.start()

        def stop():
            self.server.shutdown()
            self.server.server_close()
            self.thread.join(5)

        case.addCleanup(stop)
        self.port = self.server.server_address[1]
        self.case = case

    def call(self, method, path, body=None, token=None, headers=None):
        h = dict(headers or {})
        if token:
            h["Authorization"] = f"Bearer {token}"
        payload = None
        if body is not None:
            h["Content-Type"] = "application/json"
            payload = body if isinstance(body, str) else json.dumps(body)
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        try:
            conn.request(method, path, body=payload, headers=h)
            res = conn.getresponse()
            return Response(res.status, res.headers, res.read().decode())
        finally:
            conn.close()

    def token_for(self, to, kind=""):
        mails = [x for x in self.mailer.outbox if x["to"] == to and (kind == "" or kind in x["text"])]
        self.case.assertTrue(mails, f"no {kind} mail for {to}")
        return re.search(r"token=([A-Za-z0-9_-]+)", mails[-1]["text"]).group(1)

    def register(self, email, password=PASSWORD, verify=True, org_name=None):
        body = {"email": email, "password": password}
        if org_name:
            body["orgName"] = org_name
        r = self.call("POST", "/signup", body)
        self.case.assertEqual(r.status, 201, r.text)
        if verify:
            token = self.token_for(email.lower().strip(), "verify-email")
            self.case.assertEqual(self.call("POST", "/verify-email", {"token": token}).status, 200)
        return r.json

    def login(self, email, password=PASSWORD, **extra):
        return self.call("POST", "/login", {"email": email, "password": password, **extra})

    def user(self, email, **options):
        ids = self.register(email, **options)
        r = self.login(email)
        self.case.assertEqual(r.status, 200, r.text)
        return Person(self, email, ids, r.json)

    def advance(self, ms):
        self.now_ms += ms


def dump(db):
    names = [r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")]
    return "\n".join(f"{n}: {json.dumps(db.execute(f'SELECT * FROM {chr(34)}{n}{chr(34)}').fetchall())}" for n in names)


class Base(unittest.TestCase):
    def boot(self, **options):
        return Context(self, **options)

    def enable_2fa(self, a, ctx):
        setup = a.call("POST", "/2fa/setup")
        self.assertEqual(setup.status, 200, setup.text)
        enabled = a.call("POST", "/2fa/enable", {"code": ref_totp(setup.json["secret"], ctx.now_ms)})
        self.assertEqual(enabled.status, 200, enabled.text)
        return setup.json["secret"]


# ------------------------------------------------------------------ crypto helpers


class CryptoTest(unittest.TestCase):
    def test_base32_rfc4648_vectors_without_padding_tolerant_decoding(self):
        vectors = [("", ""), ("f", "MY"), ("fo", "MZXQ"), ("foo", "MZXW6"), ("foob", "MZXW6YQ"), ("fooba", "MZXW6YTB"), ("foobar", "MZXW6YTBOI")]
        for plain, encoded in vectors:
            self.assertEqual(m.base32_encode(plain.encode()), encoded, plain)
            self.assertEqual(m.base32_decode(encoded), plain.encode())
        self.assertEqual(m.base32_decode("mzxw 6ytb oi======"), b"foobar")
        with self.assertRaises(ValueError):
            m.base32_decode("MZXW1")
        data = bytes((i * 37) % 256 for i in range(100))
        self.assertEqual(m.base32_decode(m.base32_encode(data)), data)

    def test_hotp_rfc4226_vectors(self):
        secret = b"12345678901234567890"
        expected = ["755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"]
        for counter, code in enumerate(expected):
            self.assertEqual(m.hotp(secret, counter), code, f"counter {counter}")
        self.assertEqual(m.hotp(secret, 0, 8), "84755224")
        self.assertEqual(len(m.hotp(secret, 0, 4)), 4)

    def test_totp_rfc6238_vectors(self):
        secret = b"12345678901234567890"
        self.assertEqual(m.totp(secret, 59_000), "287082")
        self.assertEqual(m.totp(secret, 1_111_111_109_000), "081804")
        self.assertEqual(m.totp(secret, 1_234_567_890_000), "005924")
        self.assertEqual(m.totp(secret, 59_000, digits=8), "94287082")
        self.assertEqual(m.totp(secret, 59_000), m.totp(secret, 30_000), "same 30 second step")
        self.assertNotEqual(m.totp(secret, 59_000), m.totp(secret, 60_000))


# ------------------------------------------------------------------ sign-up and verification


class SignupTest(Base):
    def test_signup_creates_user_and_org_and_mails_link(self):
        ctx = self.boot()
        r = ctx.call("POST", "/signup", {"email": "  Alice@Example.COM ", "password": PASSWORD})
        self.assertEqual(r.status, 201)
        self.assertTrue(r.json["userId"] and r.json["orgId"])
        self.assertIsNone(re.search(r"password|hash", r.text, re.I))
        self.assertEqual(len(ctx.mailer.outbox), 1)
        mail = ctx.mailer.outbox[0]
        self.assertEqual(mail["to"], "alice@example.com")
        self.assertRegex(mail["text"], r"https://app\.example\.com/verify-email\?token=[A-Za-z0-9_-]{43}")
        self.assertTrue(mail["subject"])

    def test_signup_validation_and_duplicates(self):
        ctx = self.boot()
        bad = [{}, {"email": "nope", "password": PASSWORD}, {"email": "a@b", "password": PASSWORD}, {"email": "a@example.com", "password": "short"},
               {"email": "a@example.com", "password": "x" * 129}, {"email": "a@example.com"}, {"email": 5, "password": PASSWORD},
               {"email": "a@example.com", "password": PASSWORD, "orgName": ""}]
        for body in bad:
            r = ctx.call("POST", "/signup", body)
            self.assertEqual(r.status, 400, json.dumps(body))
            self.assertEqual(r.json["error"]["code"], "validation_failed")
        ctx.register("dup@example.com")
        again = ctx.call("POST", "/signup", {"email": "DUP@example.com", "password": PASSWORD})
        self.assertEqual(again.status, 409)
        self.assertEqual(again.json["error"]["code"], "email_taken")

    def test_first_org_defaults_its_name_and_can_be_named(self):
        ctx = self.boot()
        a = ctx.user("alice@example.com")
        b = ctx.user("bob@example.com", org_name="Bobcorp")
        org_a = a.call("GET", "/me").json["orgs"][0]
        org_b = b.call("GET", "/me").json["orgs"][0]
        self.assertEqual([org_a["name"], org_a["role"], org_b["name"], org_b["role"]], ["alice's workspace", "owner", "Bobcorp", "owner"])

    def test_login_requires_verified_email_and_link_verifies_once(self):
        ctx = self.boot()
        ctx.register("v@example.com", verify=False)
        early = ctx.login("v@example.com")
        self.assertEqual(early.status, 403)
        self.assertEqual(early.json["error"]["code"], "email_not_verified")
        token = ctx.token_for("v@example.com")
        self.assertEqual(ctx.call("POST", "/verify-email", {"token": token}).json, {"verified": True})
        self.assertEqual(ctx.login("v@example.com").status, 200)
        again = ctx.call("POST", "/verify-email", {"token": token})
        self.assertEqual(again.status, 400)
        self.assertEqual(again.json["error"]["code"], "invalid_token")

    def test_wrong_password_on_unverified_account_is_invalid_credentials(self):
        ctx = self.boot()
        ctx.register("v@example.com", verify=False)
        r = ctx.login("v@example.com", password="wrong-password-1")
        self.assertEqual(r.json["error"]["code"], "invalid_credentials")

    def test_verification_tokens_expire_and_resend_invalidates_older(self):
        ctx = self.boot()
        ctx.register("v@example.com", verify=False)
        first = ctx.token_for("v@example.com")
        ctx.advance(24 * 60 * MIN + 1000)
        self.assertEqual(ctx.call("POST", "/verify-email", {"token": first}).status, 400)
        self.assertEqual(ctx.call("POST", "/verify-email/resend", {"email": "v@example.com"}).status, 202)
        second = ctx.token_for("v@example.com")
        self.assertNotEqual(first, second)
        self.assertEqual(ctx.call("POST", "/verify-email", {"token": second}).status, 200)
        self.assertEqual(ctx.call("POST", "/verify-email", {"token": first}).status, 400)

    def test_resend_never_reveals_accounts_and_skips_verified_users(self):
        ctx = self.boot()
        ctx.register("done@example.com")
        before = len(ctx.mailer.outbox)
        for email in ("done@example.com", "ghost@example.com"):
            self.assertEqual(ctx.call("POST", "/verify-email/resend", {"email": email}).status, 202)
        self.assertEqual(len(ctx.mailer.outbox), before)


# ------------------------------------------------------------------ login and lockout


class LoginTest(Base):
    def test_login_returns_bearer_pair_and_me_works(self):
        ctx = self.boot()
        ctx.register("a@example.com")
        r = ctx.login("A@Example.com")
        self.assertEqual(r.status, 200)
        self.assertEqual(r.json["tokenType"], "Bearer")
        self.assertEqual(r.json["expiresIn"], 900)
        self.assertRegex(r.json["refreshToken"], r"^rt_[A-Za-z0-9_-]{43}$")
        claims = b64url_json(r.json["accessToken"].split(".")[1])
        self.assertEqual(claims["typ"], "access")
        self.assertEqual(claims["exp"] - claims["iat"], 900)
        self.assertEqual(claims["iat"], START // 1000)
        self.assertEqual(r.headers.get("Cache-Control"), "no-store")
        me = ctx.call("GET", "/me", token=r.json["accessToken"])
        self.assertEqual(me.status, 200)
        self.assertEqual([me.json["email"], me.json["emailVerified"], me.json["totpEnabled"]], ["a@example.com", True, False])

    def test_identical_responses_for_unknown_users_and_wrong_passwords(self):
        ctx = self.boot()
        ctx.register("a@example.com")
        wrong = ctx.login("a@example.com", password="not-the-password")
        unknown = ctx.login("ghost@example.com")
        self.assertEqual(wrong.status, 401)
        self.assertEqual(unknown.status, 401)
        self.assertEqual(wrong.json, unknown.json)
        self.assertEqual(wrong.json["error"]["code"], "invalid_credentials")
        for body in ({}, {"email": "a@example.com"}, {"password": PASSWORD}, {"email": 5, "password": 5}):
            self.assertEqual(ctx.call("POST", "/login", body).status, 401, json.dumps(body))

    def test_lockout_five_failures_lock_for_fifteen_minutes(self):
        ctx = self.boot()
        ctx.register("a@example.com")
        for i in range(5):
            self.assertEqual(ctx.login("a@example.com", password="wrong-password-1").status, 401, f"attempt {i + 1}")
        locked = ctx.login("a@example.com")
        self.assertEqual(locked.status, 429)
        self.assertEqual(locked.json["error"]["code"], "account_locked")
        self.assertEqual(int(locked.headers.get("Retry-After")), 900)
        ctx.advance(14 * MIN)
        still = ctx.login("a@example.com")
        self.assertEqual(still.status, 429)
        self.assertEqual(int(still.headers.get("Retry-After")), 60)
        ctx.advance(MIN)
        self.assertEqual(ctx.login("a@example.com").status, 200)

    def test_lockout_success_resets_counter_unknown_emails_never_lock(self):
        ctx = self.boot()
        ctx.register("a@example.com")
        for _ in range(4):
            ctx.login("a@example.com", password="wrong-password-1")
        self.assertEqual(ctx.login("a@example.com").status, 200)
        for _ in range(4):
            ctx.login("a@example.com", password="wrong-password-1")
        self.assertEqual(ctx.login("a@example.com").status, 200)
        for _ in range(12):
            self.assertEqual(ctx.login("ghost@example.com").status, 401)


# ------------------------------------------------------------------ tokens and sessions


class TokenTest(Base):
    def test_access_tokens_expire_after_fifteen_minutes(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        ctx.advance(899_000)
        self.assertEqual(ctx.call("GET", "/me", token=a.access_token).status, 200)
        ctx.advance(1000)
        r = ctx.call("GET", "/me", token=a.access_token)
        self.assertEqual(r.status, 401)
        self.assertEqual(r.json["error"]["code"], "unauthenticated")

    def test_forged_tampered_and_foreign_tokens_are_rejected(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        h, p, s = a.access_token.split(".")
        claims = b64url_json(p)
        head = {"alg": "HS256", "typ": "JWT"}
        tokens = {
            "flipped signature": f"{h}.{p}.{s[:-2]}{'BB' if s.endswith('AA') else 'AA'}",
            "payload swapped": f"{h}.{b64url({**claims, 'sub': 'someone-else'})}.{s}",
            "alg none": f"{b64url({'alg': 'none'})}.{p}.",
            "wrong secret": sign(head, claims, "another-secret"),
            "valid signature but unknown session": sign(head, {**claims, "sid": "no-such-session"}, SECRET),
            "wrong typ": sign(head, {**claims, "typ": "refresh"}, SECRET),
            "garbage": "not.a.jwt",
            "empty": "",
        }
        for label, token in tokens.items():
            self.assertEqual(ctx.call("GET", "/me", token=token).status, 401, label)
        self.assertEqual(ctx.call("GET", "/me").status, 401)
        self.assertEqual(ctx.call("GET", "/me", headers={"Authorization": "Basic abc"}).status, 401)
        self.assertEqual(ctx.call("GET", "/me", headers={"Authorization": f"Bearer{a.access_token}"}).status, 401)

    def test_refresh_rotates_tokens(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        r = ctx.call("POST", "/token/refresh", {"refreshToken": a.refresh_token})
        self.assertEqual(r.status, 200)
        self.assertNotEqual(r.json["refreshToken"], a.refresh_token)
        self.assertEqual(ctx.call("GET", "/me", token=r.json["accessToken"]).status, 200)
        self.assertEqual(ctx.call("POST", "/token/refresh", {"refreshToken": r.json["refreshToken"]}).status, 200)

    def test_refresh_reuse_is_detected_and_revokes_the_session(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        second = ctx.call("POST", "/token/refresh", {"refreshToken": a.refresh_token}).json
        replay = ctx.call("POST", "/token/refresh", {"refreshToken": a.refresh_token})
        self.assertEqual(replay.status, 401)
        self.assertEqual(replay.json["error"]["code"], "refresh_reuse_detected")
        afterwards = ctx.call("POST", "/token/refresh", {"refreshToken": second["refreshToken"]})
        self.assertEqual(afterwards.status, 401)
        self.assertEqual(afterwards.json["error"]["code"], "invalid_refresh_token")
        self.assertEqual(ctx.call("GET", "/me", token=second["accessToken"]).status, 401)
        self.assertEqual(ctx.call("GET", "/me", token=a.access_token).status, 401)

    def test_refresh_tokens_expire_after_thirty_days_unknown_rejected(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        for token in ("rt_unknown", "", None, 42):
            body = {} if token is None else {"refreshToken": token}
            self.assertEqual(ctx.call("POST", "/token/refresh", body).json["error"]["code"], "invalid_refresh_token")
        ctx.advance(30 * DAY + 1000)
        r = ctx.call("POST", "/token/refresh", {"refreshToken": a.refresh_token})
        self.assertEqual(r.status, 401)
        self.assertEqual(r.json["error"]["code"], "invalid_refresh_token")

    def test_logout_ends_only_that_session_immediately(self):
        ctx = self.boot()
        ctx.register("a@example.com")
        one = ctx.login("a@example.com").json
        two = ctx.login("a@example.com").json
        self.assertEqual(ctx.call("POST", "/logout", token=one["accessToken"]).status, 204)
        self.assertEqual(ctx.call("GET", "/me", token=one["accessToken"]).status, 401)
        self.assertEqual(ctx.call("POST", "/token/refresh", {"refreshToken": one["refreshToken"]}).status, 401)
        self.assertEqual(ctx.call("GET", "/me", token=two["accessToken"]).status, 200)
        self.assertEqual(ctx.call("POST", "/logout").status, 401)


# ------------------------------------------------------------------ password reset


class ResetTest(Base):
    def test_forgot_answers_202_for_everyone_and_mails_only_real_accounts(self):
        ctx = self.boot()
        ctx.register("a@example.com")
        before = len(ctx.mailer.outbox)
        known = ctx.call("POST", "/password/forgot", {"email": "A@example.com"})
        unknown = ctx.call("POST", "/password/forgot", {"email": "ghost@example.com"})
        self.assertEqual([known.status, unknown.status], [202, 202])
        self.assertEqual(known.json, unknown.json)
        self.assertEqual(len(ctx.mailer.outbox), before + 1)
        self.assertIn("/reset-password?token=", ctx.mailer.outbox[-1]["text"])
        self.assertEqual(ctx.call("POST", "/password/forgot", {}).status, 202)

    def test_reset_changes_password_revokes_sessions_and_works_once(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        ctx.call("POST", "/password/forgot", {"email": "a@example.com"})
        token = ctx.token_for("a@example.com", "reset-password")
        r = ctx.call("POST", "/password/reset", {"token": token, "password": "a-brand-new-pass-2"})
        self.assertEqual(r.status, 200)
        self.assertEqual(ctx.login("a@example.com").status, 401)
        self.assertEqual(ctx.login("a@example.com", password="a-brand-new-pass-2").status, 200)
        self.assertEqual(ctx.call("GET", "/me", token=a.access_token).status, 401, "old sessions are revoked")
        self.assertEqual(ctx.call("POST", "/token/refresh", {"refreshToken": a.refresh_token}).status, 401)
        again = ctx.call("POST", "/password/reset", {"token": token, "password": "yet-another-pass-3"})
        self.assertEqual(again.json["error"]["code"], "invalid_token")

    def test_weak_new_password_does_not_spend_the_token(self):
        ctx = self.boot()
        ctx.register("a@example.com")
        ctx.call("POST", "/password/forgot", {"email": "a@example.com"})
        token = ctx.token_for("a@example.com", "reset-password")
        weak = ctx.call("POST", "/password/reset", {"token": token, "password": "short"})
        self.assertEqual(weak.status, 400)
        self.assertEqual(weak.json["error"]["code"], "validation_failed")
        self.assertEqual(ctx.call("POST", "/password/reset", {"token": token, "password": "long-enough-password-4"}).status, 200)
        self.assertEqual(ctx.login("a@example.com", password="long-enough-password-4").status, 200)

    def test_reset_tokens_expire_and_newer_request_replaces_older(self):
        ctx = self.boot()
        ctx.register("a@example.com")
        ctx.call("POST", "/password/forgot", {"email": "a@example.com"})
        first = ctx.token_for("a@example.com", "reset-password")
        ctx.call("POST", "/password/forgot", {"email": "a@example.com"})
        second = ctx.token_for("a@example.com", "reset-password")
        self.assertEqual(ctx.call("POST", "/password/reset", {"token": first, "password": "long-enough-password-4"}).status, 400)
        ctx.advance(61 * MIN)
        self.assertEqual(ctx.call("POST", "/password/reset", {"token": second, "password": "long-enough-password-4"}).status, 400)

    def test_reset_also_clears_a_lockout(self):
        ctx = self.boot()
        ctx.register("a@example.com")
        for _ in range(5):
            ctx.login("a@example.com", password="wrong-password-1")
        self.assertEqual(ctx.login("a@example.com").status, 429)
        ctx.call("POST", "/password/forgot", {"email": "a@example.com"})
        ctx.call("POST", "/password/reset", {"token": ctx.token_for("a@example.com", "reset-password"), "password": "long-enough-password-4"})
        self.assertEqual(ctx.login("a@example.com", password="long-enough-password-4").status, 200)


# ------------------------------------------------------------------ two-factor authentication


class TwoFactorTest(Base):
    def test_setup_returns_base32_secret_and_otpauth_url(self):
        ctx = self.boot()
        a = ctx.user("alice@example.com")
        r = a.call("POST", "/2fa/setup")
        self.assertEqual(r.status, 200)
        self.assertRegex(r.json["secret"], r"^[A-Z2-7]{32}$")
        self.assertEqual(r.json["otpauthUrl"], f"otpauth://totp/Acme:alice%40example.com?secret={r.json['secret']}&issuer=Acme")
        self.assertIs(a.call("GET", "/me").json["totpEnabled"], False)

    def test_2fa_must_be_proven_before_it_is_enabled(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        secret = a.call("POST", "/2fa/setup").json["secret"]
        for code in ("000000", "12345", "abcdef", None, 123456):
            body = {} if code is None else {"code": code}
            r = a.call("POST", "/2fa/enable", body)
            self.assertEqual(r.status, 400, str(code))
            self.assertEqual(r.json["error"]["code"], "invalid_totp")
        self.assertEqual(ctx.login("a@example.com").status, 200, "not enabled yet")
        self.assertEqual(a.call("POST", "/2fa/enable", {"code": ref_totp(secret, ctx.now_ms)}).status, 200)
        self.assertIs(a.call("GET", "/me").json["totpEnabled"], True)
        self.assertEqual(a.call("POST", "/2fa/setup").status, 409)

    def test_login_needs_a_valid_one_time_code(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        secret = self.enable_2fa(a, ctx)
        missing = ctx.login("a@example.com")
        self.assertEqual(missing.status, 401)
        self.assertEqual(missing.json["error"]["code"], "totp_required")
        ctx.advance(30_000)
        self.assertEqual(ctx.login("a@example.com", totp="000000").json["error"]["code"], "invalid_totp")
        self.assertEqual(ctx.login("a@example.com", totp=ref_totp(secret, ctx.now_ms)).status, 200)

    def test_one_time_code_cannot_be_replayed_and_skew_is_tolerated(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        secret = self.enable_2fa(a, ctx)
        used_at_enable = ref_totp(secret, ctx.now_ms)
        self.assertEqual(ctx.login("a@example.com", totp=used_at_enable).json["error"]["code"], "invalid_totp", "the code used to enable cannot log in")

        ctx.advance(30_000)
        code = ref_totp(secret, ctx.now_ms)
        self.assertEqual(ctx.login("a@example.com", totp=code).status, 200)
        self.assertEqual(ctx.login("a@example.com", totp=code).json["error"]["code"], "invalid_totp", "replay")

        ctx.advance(30_000 * 4)
        previous = ref_totp(secret, ctx.now_ms - 30_000)
        self.assertEqual(ctx.login("a@example.com", totp=previous).status, 200, "previous step is within the window")
        ctx.advance(30_000 * 6)
        stale = ref_totp(secret, ctx.now_ms - 60_000)
        self.assertEqual(ctx.login("a@example.com", totp=stale).json["error"]["code"], "invalid_totp", "two steps old")
        nxt = ref_totp(secret, ctx.now_ms + 30_000)
        self.assertEqual(ctx.login("a@example.com", totp=nxt).status, 200, "next step is within the window")

    def test_wrong_one_time_codes_count_toward_the_lockout(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        self.enable_2fa(a, ctx)
        ctx.advance(30_000)
        for _ in range(5):
            self.assertEqual(ctx.login("a@example.com", totp="000000").status, 401)
        self.assertEqual(ctx.login("a@example.com", totp="000000").status, 429)

    def test_disabling_2fa_needs_password_and_valid_code(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        secret = self.enable_2fa(a, ctx)
        ctx.advance(30_000)
        code = ref_totp(secret, ctx.now_ms)
        self.assertEqual(a.call("POST", "/2fa/disable", {"password": "wrong-password-1", "code": code}).status, 401)
        self.assertEqual(a.call("POST", "/2fa/disable", {"password": PASSWORD, "code": "000000"}).status, 400)
        self.assertEqual(a.call("POST", "/2fa/disable", {"password": PASSWORD, "code": code}).json, {"enabled": False})
        self.assertEqual(ctx.login("a@example.com").status, 200)


# ------------------------------------------------------------------ API keys


class ApiKeyTest(Base):
    def test_shown_once_usable_as_credentials_listed_without_secret(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        created = a.call("POST", "/api-keys", {"name": "ci"})
        self.assertEqual(created.status, 201)
        key = created.json["key"]
        self.assertRegex(key, r"^sk_live_[0-9a-f]{8}_[A-Za-z0-9_-]{43}$")
        self.assertEqual(created.json["prefix"], key[8:16])
        me = ctx.call("GET", "/me", token=key)
        self.assertEqual(me.status, 200)
        self.assertEqual(me.json["email"], "a@example.com")
        ctx.advance(5000)
        ctx.call("GET", "/me", token=key)
        listing = a.call("GET", "/api-keys")
        self.assertEqual(listing.status, 200)
        self.assertEqual(len(listing.json["data"]), 1)
        item = listing.json["data"][0]
        self.assertEqual({k: item[k] for k in ("id", "name", "prefix", "lastUsedAt")}, {"id": created.json["id"], "name": "ci", "prefix": created.json["prefix"], "lastUsedAt": ctx.now_ms})
        self.assertIsNone(re.search(r"sk_live_[0-9a-f]{8}_[A-Za-z0-9_-]{20}", listing.text))
        self.assertEqual(a.call("POST", "/api-keys", {}).status, 400)

    def test_keys_cannot_manage_credentials_revoked_and_invalid_keys_rejected(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        key = a.call("POST", "/api-keys", {"name": "ci"}).json
        for method, path in (("POST", "/api-keys"), ("GET", "/api-keys"), ("POST", "/logout"), ("POST", "/2fa/setup")):
            r = ctx.call(method, path, body={"name": "x"} if method == "POST" else None, token=key["key"])
            self.assertEqual(r.status, 401, f"{method} {path}")
        self.assertEqual(ctx.call("GET", "/me", token=key["key"] + "x").status, 401)
        self.assertEqual(ctx.call("GET", "/me", token="sk_live_deadbeef_nothing").status, 401)
        self.assertEqual(a.call("DELETE", f"/api-keys/{key['id']}").status, 204)
        self.assertEqual(ctx.call("GET", "/me", token=key["key"]).status, 401)
        self.assertEqual(a.call("DELETE", f"/api-keys/{key['id']}").status, 404)
        self.assertEqual(a.call("GET", "/api-keys").json["data"], [])

    def test_keys_are_private_to_their_owner(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        b = ctx.user("b@example.com")
        key = a.call("POST", "/api-keys", {"name": "ci"}).json
        self.assertEqual(b.call("DELETE", f"/api-keys/{key['id']}").status, 404)
        self.assertEqual(ctx.call("GET", "/me", token=key["key"]).json["email"], "a@example.com")
        self.assertEqual(b.call("GET", "/api-keys").json["data"], [])


# ------------------------------------------------------------------ organizations and roles


class OrgTest(Base):
    def team(self):
        ctx = self.boot()
        owner = ctx.user("owner@example.com", org_name="Team")
        people = {n: ctx.user(f"{n}@example.com") for n in ("admin", "member", "other", "fresh")}
        org_id = owner.org_id

        def add(who, email, role=None):
            return who.call("POST", f"/orgs/{org_id}/members", {"email": email, **({"role": role} if role else {})})

        self.assertEqual(add(owner, "admin@example.com", "admin").status, 201)
        self.assertEqual(add(owner, "member@example.com").status, 201)
        return ctx, owner, people, org_id, add

    def test_create_list_and_tenant_isolation(self):
        ctx = self.boot()
        a = ctx.user("a@example.com")
        b = ctx.user("b@example.com")
        created = a.call("POST", "/orgs", {"name": "Acme Inc"})
        self.assertEqual(created.status, 201)
        self.assertEqual([created.json["name"], created.json["role"]], ["Acme Inc", "owner"])
        self.assertEqual(len(a.call("GET", "/orgs").json["data"]), 2)
        self.assertEqual(a.call("POST", "/orgs", {"name": ""}).status, 400)
        oid = created.json["id"]
        cases = [("GET", f"/orgs/{oid}/members", None), ("POST", f"/orgs/{oid}/members", {"email": "b@example.com"}),
                 ("PATCH", f"/orgs/{oid}/members/{a.user_id}", {"role": "admin"}), ("DELETE", f"/orgs/{oid}/members/{a.user_id}", None),
                 ("GET", "/orgs/not-a-real-id/members", None)]
        for method, path, body in cases:
            self.assertEqual(b.call(method, path, body).status, 404, f"{method} {path}")
        self.assertEqual(ctx.call("GET", f"/orgs/{oid}/members").status, 401)

    def test_listing_is_available_to_every_member(self):
        ctx, owner, people, org_id, add = self.team()
        r = people["member"].call("GET", f"/orgs/{org_id}/members")
        self.assertEqual(r.status, 200)
        self.assertEqual([[x["email"], x["role"]] for x in r.json["data"]], [["admin@example.com", "admin"], ["member@example.com", "member"], ["owner@example.com", "owner"]])
        self.assertEqual(len(owner.call("GET", f"/orgs/{org_id}/members").json["data"]), 3)

    def test_who_may_add_whom(self):
        ctx, owner, p, org_id, add = self.team()
        self.assertEqual(add(p["member"], "other@example.com").status, 403, "members cannot add")
        self.assertEqual(add(p["admin"], "other@example.com").status, 201, "admins add members")
        self.assertEqual(add(p["admin"], "fresh@example.com", "admin").status, 403, "only the owner adds admins")
        self.assertEqual(add(owner, "fresh@example.com", "owner").status, 400)
        self.assertEqual(add(owner, "fresh@example.com", "wizard").status, 400)
        self.assertEqual(add(owner, "ghost@example.com").json["error"]["code"], "user_not_found")
        self.assertEqual(add(owner, "member@example.com").status, 409)
        self.assertEqual(add(owner, "fresh@example.com", "admin").status, 201)
        self.assertEqual(p["fresh"].call("GET", f"/orgs/{org_id}/members").status, 200)
        self.assertEqual(p["other"].call("GET", f"/orgs/{org_id}/members").status, 200)

    def test_only_the_owner_changes_roles_and_never_the_owners(self):
        ctx, owner, p, org_id, add = self.team()

        def patch(who, uid, role):
            return who.call("PATCH", f"/orgs/{org_id}/members/{uid}", {"role": role})

        self.assertEqual(patch(p["admin"], p["member"].user_id, "admin").status, 403)
        self.assertEqual(patch(p["member"], p["member"].user_id, "admin").status, 403)
        self.assertEqual(patch(owner, p["member"].user_id, "admin").json, {"userId": p["member"].user_id, "role": "admin"})
        self.assertEqual(patch(owner, owner.user_id, "member").json["error"]["code"], "cannot_change_owner")
        self.assertEqual(patch(owner, p["member"].user_id, "owner").status, 400)
        self.assertEqual(patch(owner, p["other"].user_id, "admin").status, 404, "not a member")
        listing = p["member"].call("GET", f"/orgs/{org_id}/members").json["data"]
        self.assertEqual(next(x for x in listing if x["userId"] == p["member"].user_id)["role"], "admin")

    def test_removal_rules(self):
        ctx, owner, p, org_id, add = self.team()
        add(owner, "other@example.com", "admin")

        def remove(who, uid):
            return who.call("DELETE", f"/orgs/{org_id}/members/{uid}")

        self.assertEqual(remove(p["member"], p["other"].user_id).status, 403, "members cannot remove others")
        self.assertEqual(remove(p["admin"], owner.user_id).status, 403, "nobody removes the owner")
        self.assertEqual(remove(p["admin"], p["other"].user_id).status, 403, "admins cannot remove admins")
        self.assertEqual(remove(owner, "nobody").status, 404)
        self.assertEqual(remove(p["admin"], p["member"].user_id).status, 204, "admins remove members")
        self.assertEqual(p["member"].call("GET", f"/orgs/{org_id}/members").status, 404, "removed members lose access")
        self.assertEqual(remove(owner, owner.user_id).json["error"]["code"], "owner_cannot_leave")
        self.assertEqual(remove(p["other"], p["other"].user_id).status, 204, "anyone may leave")
        self.assertEqual(remove(owner, p["admin"].user_id).status, 204, "the owner removes admins")
        self.assertEqual(len(owner.call("GET", f"/orgs/{org_id}/members").json["data"]), 1)

    def test_api_keys_carry_their_owners_permissions(self):
        ctx, owner, p, org_id, add = self.team()
        member_key = p["member"].call("POST", "/api-keys", {"name": "bot"}).json["key"]
        owner_key = owner.call("POST", "/api-keys", {"name": "bot"}).json["key"]
        self.assertEqual(ctx.call("GET", f"/orgs/{org_id}/members", token=member_key).status, 200)
        self.assertEqual(ctx.call("POST", f"/orgs/{org_id}/members", {"email": "other@example.com"}, token=member_key).status, 403)
        self.assertEqual(ctx.call("POST", f"/orgs/{org_id}/members", {"email": "other@example.com"}, token=owner_key).status, 201)


# ------------------------------------------------------------------ HTTP behavior and secrets at rest


class HttpTest(Base):
    def test_unknown_routes_wrong_methods_bad_bodies(self):
        ctx = self.boot()
        self.assertEqual(ctx.call("GET", "/nope").status, 404)
        wrong = ctx.call("GET", "/login")
        self.assertEqual(wrong.status, 405)
        self.assertIn("POST", wrong.headers.get("Allow"))
        bad = ctx.call("POST", "/login", "{not json")
        self.assertEqual(bad.status, 400)
        self.assertEqual(bad.json["error"]["code"], "invalid_json")
        big = ctx.call("POST", "/signup", json.dumps({"email": "a@example.com", "password": PASSWORD, "pad": "x" * 120_000}))
        self.assertEqual(big.status, 413)
        self.assertEqual(ctx.call("POST", "/login").status, 401, "an empty body is just missing credentials")

    def test_errors_never_leak_internals(self):
        ctx = self.boot()
        responses = [
            ctx.call("POST", "/token/refresh", {"refreshToken": "' OR 1=1 --"}),
            ctx.call("POST", "/login", {"email": "x' OR '1'='1", "password": PASSWORD}),
            ctx.call("GET", "/orgs/%27%22/members", token="x"),
        ]
        for r in responses:
            self.assertTrue(400 <= r.status < 500, r.text)
            self.assertIsNone(re.search(r"SQLITE|sqlite|Traceback|\.py", r.text, re.I))

    def test_secrets_at_rest_are_never_stored_in_plaintext(self):
        ctx = self.boot()
        password = "plaintext-canary-password-9"
        ctx.register("canary@example.com", password=password)
        verify_token = ctx.token_for("canary@example.com", "verify-email")
        tokens = ctx.login("canary@example.com", password=password).json
        key = ctx.call("POST", "/api-keys", {"name": "k"}, token=tokens["accessToken"]).json["key"]
        ctx.call("POST", "/password/forgot", {"email": "canary@example.com"})
        reset_token = ctx.token_for("canary@example.com", "reset-password")
        rotated = ctx.call("POST", "/token/refresh", {"refreshToken": tokens["refreshToken"]}).json
        everything = dump(ctx.db)
        secrets = {"password": password, "verifyToken": verify_token, "resetToken": reset_token, "key": key, "refresh1": tokens["refreshToken"],
                   "refresh2": rotated["refreshToken"], "access": tokens["accessToken"], "keySecretPart": "_".join(key.split("_")[3:])}
        for label, secret in secrets.items():
            self.assertNotIn(secret, everything, f"{label} found in the database")
        self.assertIn("canary@example.com", everything)


if __name__ == "__main__":
    unittest.main()
