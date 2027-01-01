import base64
import os
import re
import socket
import socketserver
import sys
import threading
import time
import unittest
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))
import smtp_mail as m  # noqa: E402


# ---- independent MIME reader used by the tests ------------------------------------------
def parse_headers(block):
    headers = {}
    for line in re.sub(r"\r\n[ \t]+", " ", block).split("\r\n"):
        i = line.index(":")
        headers[line[:i].lower()] = line[i + 1 :].strip()
    return headers


class Mime:
    def __init__(self, headers, body=None, parts=None):
        self.headers, self.body, self.parts = headers, body, parts


def parse_mime(raw):
    assert not re.search(r"(^|[^\r])\n", raw), "every line ending must be CRLF"
    split = raw.index("\r\n\r\n")
    headers = parse_headers(raw[:split])
    body = raw[split + 4 :]
    boundary = re.search(r'boundary="([^"]+)"', headers.get("content-type", ""))
    if boundary:
        chunks = body.split(f"--{boundary[1]}")
        assert chunks[-1].strip() == "--", "closing boundary"
        parts = [parse_mime(re.sub(r"\r\n\Z", "", re.sub(r"\A\r\n", "", c))) for c in chunks[1:-1]]
        return Mime(headers, parts=parts)
    if headers.get("content-transfer-encoding") == "base64":
        for line in body.split("\r\n"):
            assert len(line) <= 76, "base64 lines are at most 76 characters"
        return Mime(headers, body=base64.b64decode(body.replace("\r\n", "")))
    return Mime(headers, body=body.encode())


def decode_words(s):
    s = re.sub(r"(\?=)\s+(=\?)", r"\1\2", s)
    return re.sub(r"=\?UTF-8\?B\?([^?]*)\?=", lambda mo: base64.b64decode(mo[1]).decode("utf-8"), s)


BASE = dict(
    from_addr="alice@example.org",
    to=["bob@example.com"],
    subject="Hello",
    message_id="<fixed@example.org>",
    date=datetime(2023, 11, 14, 22, 13, 20, tzinfo=timezone.utc),
)


def build(**overrides):
    return m.build_message(**{**BASE, **overrides})


# ---- scriptable fake SMTP server (test infrastructure, not part of the exercise) -----------
class FakeSmtp:
    def __init__(self, *, greeting="220 fake.local ESMTP ready", ehlo=None, ehlo_reply=None, credentials=None,
                 mail_reply="250 OK", rcpt_replies=None, data_reply="354 go ahead", final_reply="250 OK queued as ABC123",
                 silent=False, drop_on=None, chunked=False):
        self.greeting = greeting
        self.ehlo = ehlo if ehlo is not None else ["fake.local at your service", "SIZE 100000", "AUTH PLAIN LOGIN", "8BITMIME"]
        self.ehlo_reply = ehlo_reply
        self.credentials = credentials
        self.mail_reply = mail_reply
        self.rcpt_replies = rcpt_replies or {}
        self.data_reply = data_reply
        self.final_reply = final_reply
        self.silent = silent
        self.drop_on = drop_on
        self.chunked = chunked
        self.commands = []
        self.messages = []
        self.connections = 0
        self.sockets = set()
        self.lock = threading.Lock()
        fake = self

        class Handler(socketserver.BaseRequestHandler):
            def handle(self):
                fake._serve(self.request)

        class Server(socketserver.ThreadingTCPServer):
            allow_reuse_address = True
            daemon_threads = True
            block_on_close = False

        self.server = Server(("127.0.0.1", 0), Handler)
        self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True)
        self.thread.start()

    def close(self):
        with self.lock:
            socks = list(self.sockets)
        for s in socks:
            try:
                s.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            s.close()
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(5)

    def _serve(self, sock):
        sock.settimeout(10)
        with self.lock:
            self.connections += 1
            self.sockets.add(sock)
        try:
            self._loop(sock)
        except OSError:
            pass
        finally:
            with self.lock:
                self.sockets.discard(sock)

    def _loop(self, sock):
        def write(text):
            data = text.encode()
            if self.chunked:
                for i in range(len(data)):
                    sock.sendall(data[i : i + 1])
            else:
                sock.sendall(data)

        def reply(line):
            write(line + "\r\n")

        state = {"mode": "command", "from": None, "rcpts": [], "data": ""}

        def finish_data():
            raw = state["data"]
            unstuffed = re.sub(r"(^|\r\n)\.\.", r"\1.", raw)
            with self.lock:
                self.messages.append({"from": state["from"], "to": list(state["rcpts"]), "data": unstuffed, "raw": raw})
            state.update(mode="command", **{"from": None}, rcpts=[])
            reply(self.final_reply)

        def handle(line):
            with self.lock:
                self.commands.append(line)
            verb = re.split(r"[ :]", line)[0].upper()
            if self.drop_on and verb == self.drop_on:
                sock.shutdown(socket.SHUT_RDWR)
                sock.close()
                return False
            if verb == "EHLO":
                if self.ehlo_reply:
                    reply(self.ehlo_reply)
                else:
                    for i, text in enumerate(self.ehlo):
                        reply(f"250{' ' if i == len(self.ehlo) - 1 else '-'}{text}")
            elif verb == "HELO":
                reply("250 fake.local")
            elif verb == "AUTH":
                parts = line.split(" ")
                mech, initial = (parts + [None, None])[1:3]
                if mech != "PLAIN" or not initial:
                    reply("504 unsupported mechanism")
                else:
                    _, user, password = base64.b64decode(initial).decode().split("\0")
                    if self.credentials and (user, password) != self.credentials:
                        reply("535 5.7.8 Authentication credentials invalid")
                    else:
                        reply("235 2.7.0 Authentication successful")
            elif verb == "MAIL":
                mo = re.match(r"MAIL FROM:<([^>]*)>", line, re.I)
                if not mo:
                    reply("501 syntax error")
                else:
                    r = self.mail_reply(mo[1]) if callable(self.mail_reply) else self.mail_reply
                    if r.startswith("250"):
                        state["from"] = mo[1]
                    reply(r)
            elif verb == "RCPT":
                mo = re.match(r"RCPT TO:<([^>]*)>", line, re.I)
                if not mo:
                    reply("501 syntax error")
                elif not state["from"]:
                    reply("503 need MAIL first")
                else:
                    r = self.rcpt_replies.get(mo[1], "250 OK")
                    if r.startswith(("250", "251")):
                        state["rcpts"].append(mo[1])
                    reply(r)
            elif verb == "DATA":
                if not state["from"] or not state["rcpts"]:
                    reply("503 need RCPT first")
                else:
                    reply(self.data_reply)
                    if self.data_reply.startswith("354"):
                        state.update(mode="data", data="")
            elif verb == "RSET":
                state.update(**{"from": None}, rcpts=[])
                reply("250 OK")
            elif verb == "NOOP":
                reply("250 OK")
            elif verb == "QUIT":
                reply("221 bye")
                sock.shutdown(socket.SHUT_WR)
                return False
            else:
                reply("500 command not recognized")
            return True

        if not self.silent:
            reply(self.greeting)
        buffer = ""
        while True:
            chunk = sock.recv(65536)
            if not chunk:
                return
            buffer += chunk.decode("utf-8", errors="replace")
            while True:
                if state["mode"] == "data":
                    end = buffer.find("\r\n.\r\n")
                    if end == -1:
                        if buffer == ".\r\n":
                            buffer = ""
                            state["data"] = ""
                            finish_data()
                        break
                    state["data"] = buffer[: end + 2]
                    buffer = buffer[end + 5 :]
                    finish_data()
                    continue
                nl = buffer.find("\r\n")
                if nl == -1:
                    break
                line, buffer = buffer[:nl], buffer[nl + 2 :]
                if not handle(line):
                    return


def until(cond, seconds=2.0):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if cond():
            return True
        time.sleep(0.005)
    return bool(cond())


STUB = "From: alice@example.org\r\nTo: bob@example.com\r\nSubject: hi\r\n\r\nbody\r\n"


def mail_args(server, **extra):
    args = dict(host="127.0.0.1", port=server.port, from_addr="alice@example.org", to=["bob@example.com"], message=STUB, timeout=1.0)
    args.update(extra)
    return args


def code_is(category, code=None, retryable=None):
    def check(e):
        return (
            isinstance(e, m.MailError)
            and e.category == category
            and (code is None or e.code == code)
            and (retryable is None or e.retryable == retryable)
        )

    return check


# ------------------------------------------------------------------ headers and addresses


class HeaderTests(unittest.TestCase):
    def assertRaisesMail(self, category, fn, *args, **kw):
        with self.assertRaises(m.MailError) as cm:
            fn(*args, **kw)
        self.assertEqual(cm.exception.category, category)

    def test_mail_error_retryable(self):
        self.assertTrue(m.MailError("temporary", "x", 451).retryable)
        self.assertTrue(m.MailError("network", "x").retryable)
        self.assertFalse(m.MailError("permanent", "x", 550).retryable)
        self.assertFalse(m.MailError("invalid", "x").retryable)
        self.assertFalse(m.MailError("protocol", "x").retryable)

    def test_encode_header_ascii_passes_through_other_text_becomes_rfc_2047_words(self):
        self.assertEqual(m.encode_header("Plain subject"), "Plain subject")
        encoded = m.encode_header("Ünïcödé ✓")
        self.assertRegex(encoded, r"^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$")
        self.assertEqual(decode_words(encoded), "Ünïcödé ✓")

    def test_encode_header_long_text_is_split_into_words_of_at_most_75_characters(self):
        text = "データ" * 40 + " 🙂" * 20
        encoded = m.encode_header(text)
        words = encoded.split("\r\n ")
        self.assertGreater(len(words), 3)
        for w in words:
            self.assertLessEqual(len(w), 75, f"word of {len(w)} characters")
            payload = re.search(r"\?B\?(.*)\?=", w)[1]
            base64.b64decode(payload).decode("utf-8")  # raises if a character was cut in half
        self.assertEqual(decode_words(encoded), text)

    def test_encode_header_rejects_line_breaks(self):
        for bad in ["hi\r\nBcc: evil@example.com", "hi\nBcc: x", "a\rb", "ünï\r\nBcc: x"]:
            self.assertRaisesMail("invalid", m.encode_header, bad)

    def test_format_address(self):
        self.assertEqual(m.format_address("bob@example.com"), "bob@example.com")
        self.assertEqual(m.format_address(m.Address("bob@example.com")), "bob@example.com")
        self.assertEqual(m.format_address(m.Address("bob@example.com", "Bob Smith")), "Bob Smith <bob@example.com>")
        self.assertEqual(m.format_address(m.Address("bob@example.com", 'Smith, Bob "B"')), '"Smith, Bob \\"B\\"" <bob@example.com>')
        self.assertEqual(decode_words(m.format_address(m.Address("zoe@example.com", "Zoë Müller"))), "Zoë Müller <zoe@example.com>")

    def test_format_address_rejects_malformed_addresses_and_injection_attempts(self):
        bad = ["", "nobody", "a@b@c", "@example.com", "a@", "a b@example.com", "a@example.com\r\nBcc: x@y.z", "<a@b.c>",
               "a@b.c, d@e.f", '"quoted"@example.com', "ünï@example.com", 42, None]
        for value in bad:
            with self.subTest(value=value):
                self.assertRaisesMail("invalid", m.format_address, value)
        self.assertRaisesMail("invalid", m.format_address, m.Address("b@c.d", "Bob\r\nBcc: x"))


# ------------------------------------------------------------------ message builder


class BuilderTests(unittest.TestCase):
    def test_plain_text_message_and_header_block(self):
        raw = build(text="Hello Bob,\nThis is a test.\n")
        p = parse_mime(raw)
        self.assertEqual(p.headers["from"], "alice@example.org")
        self.assertEqual(p.headers["to"], "bob@example.com")
        self.assertEqual(p.headers["subject"], "Hello")
        self.assertEqual(p.headers["date"], "Tue, 14 Nov 2023 22:13:20 +0000")
        self.assertEqual(p.headers["message-id"], "<fixed@example.org>")
        self.assertEqual(p.headers["mime-version"], "1.0")
        self.assertEqual(p.headers["content-type"], "text/plain; charset=utf-8")
        self.assertEqual(p.body.decode(), "Hello Bob,\nThis is a test.\n")
        order = [line.split(":")[0] for line in raw.split("\r\n") if re.match(r"^[A-Z][A-Za-z-]+:", line)]
        self.assertEqual(order[:6], ["From", "To", "Subject", "Date", "Message-ID", "MIME-Version"])

    def test_html_only_unicode_bodies_empty_text(self):
        p = parse_mime(build(html="<p>héllo ✓</p>"))
        self.assertEqual(p.headers["content-type"], "text/html; charset=utf-8")
        self.assertEqual(p.body.decode(), "<p>héllo ✓</p>")
        self.assertEqual(len(parse_mime(build(text="")).body), 0)

    def test_unicode_subject_and_display_names_are_encoded_recipients_folded(self):
        raw = build(subject="Résumé ✓", from_addr=m.Address("zoe@example.org", "Zoë"),
                    to=["a@example.com", m.Address("b@example.com", "B")], cc=["c@example.com"], text="x")
        p = parse_mime(raw)
        self.assertEqual(decode_words(p.headers["subject"]), "Résumé ✓")
        self.assertEqual(decode_words(p.headers["from"]), "Zoë <zoe@example.org>")
        self.assertEqual(p.headers["to"], "a@example.com, B <b@example.com>")
        self.assertEqual(p.headers["cc"], "c@example.com")
        for line in raw.split("\r\n"):
            self.assertLessEqual(len(line), 998)
        self.assertIsNone(re.search(r"[^\x20-\x7e\r\n]", raw.split("\r\n\r\n")[0]), "headers must be pure ASCII")

    def test_text_plus_html_is_multipart_alternative_with_text_first(self):
        p = parse_mime(build(text="plain", html="<b>rich</b>"))
        self.assertRegex(p.headers["content-type"], r'^multipart/alternative; boundary="[^"]+"$')
        self.assertEqual(len(p.parts), 2)
        self.assertEqual(p.parts[0].headers["content-type"], "text/plain; charset=utf-8")
        self.assertEqual(p.parts[0].body, b"plain")
        self.assertEqual(p.parts[1].headers["content-type"], "text/html; charset=utf-8")
        self.assertEqual(p.parts[1].body, b"<b>rich</b>")

    def test_attachments_make_multipart_mixed_binary_survives_long_lines_wrap(self):
        data = bytes((i * 7) % 256 for i in range(5000))
        raw = build(text="see attached", html="<p>see attached</p>", attachments=[
            m.Attachment("data.bin", data, "application/x-test"),
            m.Attachment("notes.txt", "plain notes"),
            m.Attachment("réport.pdf", "pdf", "application/pdf"),
        ])
        p = parse_mime(raw)
        self.assertRegex(p.headers["content-type"], r"^multipart/mixed")
        self.assertEqual(len(p.parts), 4)
        self.assertRegex(p.parts[0].headers["content-type"], r"^multipart/alternative")
        self.assertEqual(len(p.parts[0].parts), 2)
        _, binary, notes, pdf = p.parts
        self.assertRegex(binary.headers["content-type"], r'^application/x-test; name="data\.bin"$')
        self.assertEqual(binary.headers["content-disposition"], 'attachment; filename="data.bin"')
        self.assertEqual(binary.body, data)
        self.assertRegex(notes.headers["content-type"], r"^application/octet-stream")
        self.assertEqual(notes.body, b"plain notes")
        self.assertRegex(pdf.headers["content-disposition"], r"""^attachment; filename="r_port\.pdf"; filename\*=UTF-8''r%C3%A9port\.pdf$""")

    def test_the_boundary_never_appears_inside_part_content(self):
        raw = build(text="--=_b_ fake boundary lines\r\n--", html="--x", attachments=[m.Attachment("a.txt", "--a--")])
        self.assertEqual(len(parse_mime(raw).parts), 2)

    def test_generated_message_ids_and_dates_are_valid(self):
        args = dict(from_addr="alice@example.org", to=["bob@example.com"], subject="s", text="t")
        p = parse_mime(m.build_message(**args))
        self.assertRegex(p.headers["message-id"], r"^<[^<>\s@]+@example\.org>$")
        self.assertIsNotNone(parsedate_to_datetime(p.headers["date"]))
        again = parse_mime(m.build_message(**args))
        self.assertNotEqual(again.headers["message-id"], p.headers["message-id"])

    def test_build_message_validates_its_input(self):
        bad = [
            dict(text="t", to=[]), dict(text="t", to="bob@example.com"), dict(), dict(text="t", subject=None),
            dict(text="t", subject="x\r\nBcc: evil@example.com"), dict(text="t", from_addr="bad"),
            dict(text="t", to=["ok@example.com", "bad address"]),
            dict(text="t", message_id="no-brackets"), dict(text="t", message_id="<a@b>\r\nX: y"),
        ] + [dict(text="t", attachments=[m.Attachment(name, "x")]) for name in ["", "a\r\nb.txt", 'a"b.txt', "../x", "dir/file", "back\\slash"]]
        for overrides in bad:
            with self.subTest(overrides=str(overrides)[:80]):
                with self.assertRaises(m.MailError) as cm:
                    build(**overrides)
                self.assertEqual(cm.exception.category, "invalid")


# ------------------------------------------------------------------ dot stuffing


class DotStuffTests(unittest.TestCase):
    def test_dot_stuff(self):
        self.assertEqual(m.dot_stuff("hello\r\n.hidden\r\n..two\r\nend.\r\n"), "hello\r\n..hidden\r\n...two\r\nend.\r\n")
        self.assertEqual(m.dot_stuff(".first"), "..first\r\n")
        self.assertEqual(m.dot_stuff("a\nb\rc\r\nd"), "a\r\nb\r\nc\r\nd\r\n")
        self.assertEqual(m.dot_stuff(""), "\r\n")
        self.assertEqual(m.dot_stuff("x\r\n.\r\n"), "x\r\n..\r\n")


# ------------------------------------------------------------------ SMTP client


class SendMailTests(unittest.TestCase):
    def server(self, **options):
        s = FakeSmtp(**options)
        self.addCleanup(s.close)
        return s

    def test_the_full_conversation_in_order(self):
        server = self.server()
        result = m.send_mail(**mail_args(server, helo_name="client.example.org"))
        self.assertEqual(result.accepted, ["bob@example.com"])
        self.assertEqual(result.rejected, [])
        self.assertRegex(result.response, r"^250 .*ABC123")
        self.assertEqual(server.commands[:4], ["EHLO client.example.org", "MAIL FROM:<alice@example.org>", "RCPT TO:<bob@example.com>", "DATA"])
        self.assertTrue(until(lambda: server.commands[-1] == "QUIT"))
        self.assertEqual(len(server.messages), 1)
        self.assertEqual((server.messages[0]["from"], server.messages[0]["to"]), ("alice@example.org", ["bob@example.com"]))
        self.assertEqual(server.messages[0]["data"], STUB)

    def test_delivers_a_real_built_message_intact_including_dot_lines(self):
        server = self.server()
        message = build(text="line\n.dot line\n..two dots\n.", attachments=[m.Attachment("x.txt", ".\n.leading")])
        m.send_mail(**mail_args(server, message=message))
        stored = server.messages[0]["data"]
        self.assertEqual(stored, m.dot_stuff(message))
        self.assertEqual(parse_mime(stored).parts[0].body.decode(), "line\n.dot line\n..two dots\n.")

    def test_a_message_with_a_lone_dot_line_does_not_end_the_data_early(self):
        server = self.server()
        message = "Subject: x\r\n\r\nbefore\r\n.\r\nafter\r\n"
        m.send_mail(**mail_args(server, message=message))
        self.assertEqual(len(server.messages), 1)
        self.assertEqual(server.messages[0]["data"], message)

    def test_multi_line_replies_and_replies_split_into_single_bytes(self):
        server = self.server(chunked=True, ehlo=["fake.local", "PIPELINING", "SIZE 5000000", "AUTH PLAIN", "ENHANCEDSTATUSCODES"])
        self.assertEqual(m.send_mail(**mail_args(server)).accepted, ["bob@example.com"])

    def test_auth_plain_with_correct_and_wrong_credentials(self):
        server = self.server(credentials=("alice", "s3cret"))
        m.send_mail(**mail_args(server, auth=m.Auth("alice", "s3cret")))
        auth_line = next(c for c in server.commands if c.startswith("AUTH"))
        self.assertEqual(auth_line, "AUTH PLAIN " + base64.b64encode(b"\0alice\0s3cret").decode())
        with self.assertRaises(m.MailError) as cm:
            m.send_mail(**mail_args(server, auth=m.Auth("alice", "wrong")))
        self.assertEqual((cm.exception.category, cm.exception.code, cm.exception.retryable), ("permanent", 535, False))
        self.assertEqual(len([c for c in server.commands if c.startswith("MAIL")]), 1, "no MAIL FROM after failed auth")

    def test_auth_requested_but_not_offered_is_a_permanent_error(self):
        server = self.server(ehlo=["fake.local", "8BITMIME"])
        with self.assertRaises(m.MailError) as cm:
            m.send_mail(**mail_args(server, auth=m.Auth("a", "b")))
        self.assertEqual(cm.exception.category, "permanent")

    def test_falls_back_to_helo_when_ehlo_is_not_understood(self):
        server = self.server(ehlo_reply="502 5.5.1 command not implemented")
        self.assertEqual(m.send_mail(**mail_args(server)).accepted, ["bob@example.com"])
        self.assertTrue(any(c.startswith("HELO") for c in server.commands))

    def test_partially_rejected_recipients_are_reported_delivery_continues(self):
        server = self.server(rcpt_replies={"ghost@example.com": "550 5.1.1 No such user", "full@example.com": "452 4.2.2 Mailbox full"})
        result = m.send_mail(**mail_args(server, to=["bob@example.com", "ghost@example.com", "full@example.com", "amy@example.com"]))
        self.assertEqual(result.accepted, ["bob@example.com", "amy@example.com"])
        self.assertEqual([(r.address, r.code) for r in result.rejected], [("ghost@example.com", 550), ("full@example.com", 452)])
        self.assertRegex(result.rejected[0].message, "No such user")
        self.assertEqual(server.messages[0]["to"], ["bob@example.com", "amy@example.com"])

    def test_all_recipients_rejected_throws_with_the_first_rejections_class(self):
        permanent = self.server(rcpt_replies={"bob@example.com": "550 no such user"})
        with self.assertRaises(m.MailError) as cm:
            m.send_mail(**mail_args(permanent))
        self.assertEqual((cm.exception.category, cm.exception.code), ("permanent", 550))
        temporary = self.server(rcpt_replies={"bob@example.com": "451 try later"})
        with self.assertRaises(m.MailError) as cm:
            m.send_mail(**mail_args(temporary))
        self.assertEqual((cm.exception.category, cm.exception.code, cm.exception.retryable), ("temporary", 451, True))
        self.assertEqual(len(permanent.messages) + len(temporary.messages), 0)

    def test_failures_at_each_stage_map_to_the_right_category(self):
        cases = [
            (dict(greeting="421 4.3.2 shutting down"), "temporary", 421),
            (dict(greeting="554 no service"), "permanent", 554),
            (dict(mail_reply="550 sender rejected"), "permanent", 550),
            (dict(mail_reply="452 too many"), "temporary", None),
            (dict(data_reply="554 transaction failed"), "permanent", None),
            (dict(final_reply="451 4.3.0 local error in processing"), "temporary", 451),
        ]
        for options, category, code in cases:
            with self.subTest(options=options):
                server = self.server(**options)
                with self.assertRaises(m.MailError) as cm:
                    m.send_mail(**mail_args(server))
                self.assertEqual(cm.exception.category, category)
                if code is not None:
                    self.assertEqual(cm.exception.code, code)

    def test_oversize_messages_are_refused_locally_using_the_advertised_size(self):
        server = self.server(ehlo=["fake.local", "SIZE 100"])
        with self.assertRaises(m.MailError) as cm:
            m.send_mail(**mail_args(server, message="x" * 500))
        self.assertEqual(cm.exception.category, "permanent")
        self.assertFalse(any(c.startswith("MAIL") for c in server.commands))

    def test_invalid_addresses_fail_before_any_connection_is_made(self):
        server = self.server()
        for options in [dict(to=["bad"]), dict(from_addr="x\r\nRCPT TO:<evil@example.com>"), dict(to=["ok@example.com", "a b@example.com"]),
                        dict(to=["a@b.c>\r\nDATA"]), dict(to=[])]:
            with self.subTest(options=options):
                with self.assertRaises(m.MailError) as cm:
                    m.send_mail(**mail_args(server, **options))
                self.assertEqual(cm.exception.category, "invalid")
        self.assertEqual(server.connections, 0)

    def test_network_failures_are_retryable_network_errors(self):
        probe = socket.socket()
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
        probe.close()  # nothing listens on this port now
        with self.assertRaises(m.MailError) as cm:
            m.send_mail(host="127.0.0.1", port=port, from_addr="a@b.c", to=["d@e.f"], message="x", timeout=0.5)
        self.assertEqual((cm.exception.category, cm.exception.retryable), ("network", True))

        silent = self.server(silent=True)
        started = time.monotonic()
        with self.assertRaises(m.MailError) as cm:
            m.send_mail(**mail_args(silent, timeout=0.15))
        self.assertEqual(cm.exception.category, "network")
        self.assertIn("timed out", str(cm.exception))
        self.assertLess(time.monotonic() - started, 1.5)

        drops = self.server(drop_on="RCPT")
        with self.assertRaises(m.MailError) as cm:
            m.send_mail(**mail_args(drops))
        self.assertEqual((cm.exception.category, cm.exception.retryable), ("network", True))

    def test_garbage_instead_of_a_reply_is_a_protocol_error(self):
        server = self.server(greeting="hello there, I am not SMTP")
        with self.assertRaises(m.MailError) as cm:
            m.send_mail(**mail_args(server))
        self.assertEqual(cm.exception.category, "protocol")

    def test_closes_the_connection_after_success_and_after_failure(self):
        ok = self.server()
        m.send_mail(**mail_args(ok))
        bad = self.server(mail_reply="550 no")
        with self.assertRaises(m.MailError):
            m.send_mail(**mail_args(bad))
        self.assertTrue(until(lambda: not ok.sockets and not bad.sockets))
        self.assertTrue(until(lambda: bad.commands[-1] == "QUIT"))


# ------------------------------------------------------------------ queue


class Scripted:
    def __init__(self, *steps):
        self.steps = steps
        self.calls = []

    def __call__(self, job):
        self.calls.append(list(job.to))
        step = self.steps[min(len(self.calls) - 1, len(self.steps) - 1)]
        return step(job) if callable(step) else step


def ok(job):
    return m.SendResult(list(job.to), [], "250 ok")


def raises(err):
    def step(job):
        raise err

    return step


class Sleeps:
    def __init__(self):
        self.waits = []

    def __call__(self, seconds):
        self.waits.append(seconds)


JOB = m.Job("a@b.c", ["x@y.z"], "m")


class QueueTests(unittest.TestCase):
    def test_success_on_the_first_attempt(self):
        q = m.MailQueue(Scripted(ok), sleep=lambda s: None)
        r = q.deliver(JOB)
        self.assertEqual(r, m.DeliveryResult("sent", 1, ["x@y.z"], []))
        self.assertEqual(q.stats(), {"sent": 1, "partial": 0, "failed": 0})

    def test_temporary_and_network_errors_are_retried_with_exponential_backoff(self):
        send = Scripted(raises(m.MailError("temporary", "greylisted", 451)), raises(m.MailError("network", "reset")), ok)
        clock = Sleeps()
        r = m.MailQueue(send, sleep=clock).deliver(JOB)
        self.assertEqual((r.status, r.attempts), ("sent", 3))
        self.assertEqual(clock.waits, [1.0, 2.0])

    def test_gives_up_after_max_attempts_and_never_sleeps_after_the_last_attempt(self):
        send = Scripted(raises(m.MailError("temporary", "busy", 421)))
        clock = Sleeps()
        q = m.MailQueue(send, sleep=clock, max_attempts=3, backoff=lambda n: n * 0.01)
        r = q.deliver(JOB)
        self.assertEqual((r.status, r.attempts), ("failed", 3))
        self.assertEqual(clock.waits, [0.01, 0.02])
        self.assertEqual([(f.address, f.code) for f in r.failed], [("x@y.z", 421)])

    def test_permanent_errors_are_not_retried(self):
        send = Scripted(raises(m.MailError("permanent", "no such domain", 550)))
        clock = Sleeps()
        r = m.MailQueue(send, sleep=clock).deliver(JOB)
        self.assertEqual((r.status, r.attempts, clock.waits), ("failed", 1, []))
        self.assertEqual(len(send.calls), 1)

    def test_only_undelivered_recipients_are_retried_5xx_rejections_are_final(self):
        first = lambda job: m.SendResult(["a@x.com"], [m.Rejection("b@x.com", 451, "try later"), m.Rejection("c@x.com", 550, "no such user")], "250")
        send = Scripted(first, ok)
        q = m.MailQueue(send, sleep=lambda s: None)
        r = q.deliver(m.Job("f@x.com", ["a@x.com", "b@x.com", "c@x.com"], "m"))
        self.assertEqual(send.calls, [["a@x.com", "b@x.com", "c@x.com"], ["b@x.com"]])
        self.assertEqual(r.status, "partial")
        self.assertEqual(r.delivered, ["a@x.com", "b@x.com"])
        self.assertEqual([(f.address, f.code) for f in r.failed], [("c@x.com", 550)])
        self.assertEqual(r.attempts, 2)
        self.assertEqual(q.stats(), {"sent": 0, "partial": 1, "failed": 0})

    def test_recipients_that_keep_getting_4xx_are_reported_failed_after_the_last_attempt(self):
        send = Scripted(lambda job: m.SendResult([], [m.Rejection(a, 452, "mailbox full") for a in job.to], ""))
        r = m.MailQueue(send, sleep=lambda s: None, max_attempts=2).deliver(m.Job("f@x.com", ["a@x.com"], "m"))
        self.assertEqual((r.status, r.attempts, [f.address for f in r.failed]), ("failed", 2, ["a@x.com"]))

    def test_unexpected_non_mail_errors_are_final_failures_not_retried(self):
        send = Scripted(raises(TypeError("bug")))
        r = m.MailQueue(send, sleep=lambda s: None).deliver(JOB)
        self.assertEqual((r.status, r.attempts), ("failed", 1))

    def test_end_to_end_against_the_fake_server_with_a_flaky_first_attempt(self):
        server = FakeSmtp()
        self.addCleanup(server.close)
        state = {"first": True}

        def send(job):
            if state["first"]:
                state["first"] = False
                raise m.MailError("temporary", "greylisted", 450)
            return m.send_mail(host="127.0.0.1", port=server.port, from_addr=job.from_addr, to=job.to, message=job.message, timeout=1.0)

        r = m.MailQueue(send, sleep=lambda s: None).deliver(m.Job("alice@example.org", ["bob@example.com"], STUB))
        self.assertEqual((r.status, r.attempts), ("sent", 2))
        self.assertEqual(len(server.messages), 1)


if __name__ == "__main__":
    unittest.main()
