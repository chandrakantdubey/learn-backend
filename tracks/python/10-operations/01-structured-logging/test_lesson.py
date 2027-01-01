import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

import json


def make(level="info", base=None):
    lines = []
    return lesson.Logger(lines.append, lambda: 1700000000, level, base), lines


class RedactTest(unittest.TestCase):
    def test_sensitive_keys_in_any_style_and_depth(self):
        data = {
            "user": "ann",
            "Password": "hunter2",
            "api-key": "k",
            "nested": {"refresh_token": "r", "keep": 1, "list": [{"Authorization": "x"}, "ok"]},
            "Set-Cookie": "sid=1",
        }
        self.assertEqual(lesson.redact(data), {
            "user": "ann",
            "Password": "[REDACTED]",
            "api-key": "[REDACTED]",
            "nested": {"refresh_token": "[REDACTED]", "keep": 1, "list": [{"Authorization": "[REDACTED]"}, "ok"]},
            "Set-Cookie": "[REDACTED]",
        })

    def test_input_is_not_mutated(self):
        data = {"password": "p", "a": {"token": "t"}}
        lesson.redact(data)
        self.assertEqual(data, {"password": "p", "a": {"token": "t"}})

    def test_bearer_tokens_in_strings(self):
        self.assertEqual(lesson.redact("header was Bearer abc.def.ghi ok"), "header was Bearer [REDACTED] ok")
        self.assertEqual(lesson.redact({"msg": "Bearer xyz"}), {"msg": "Bearer [REDACTED]"})

    def test_scalars_pass_through(self):
        self.assertEqual(lesson.redact([1, None, True, 2.5]), [1, None, True, 2.5])


class LoggerTest(unittest.TestCase):
    def test_one_json_line_with_standard_fields(self):
        log, lines = make()
        log.log("info", "started", port=8080)
        self.assertEqual(len(lines), 1)
        self.assertNotIn("\n", lines[0])
        self.assertEqual(json.loads(lines[0]), {"ts": 1700000000, "level": "info", "msg": "started", "port": 8080})
        self.assertEqual(lines[0], '{"level":"info","msg":"started","port":8080,"ts":1700000000}')

    def test_level_filtering_and_unknown_level(self):
        log, lines = make("warn")
        log.log("info", "no")
        log.log("debug", "no")
        log.log("warn", "yes")
        log.log("error", "yes")
        self.assertEqual([json.loads(l)["level"] for l in lines], ["warn", "error"])
        with self.assertRaises(ValueError):
            log.log("loud", "x")

    def test_fields_are_redacted(self):
        log, lines = make()
        log.log("info", "login", user="ann", password="hunter2", headers={"Authorization": "Bearer abc"})
        record = json.loads(lines[0])
        self.assertEqual(record["password"], "[REDACTED]")
        self.assertEqual(record["headers"], {"Authorization": "[REDACTED]"})
        self.assertNotIn("hunter2", lines[0])

    def test_child_adds_base_fields_and_events_win(self):
        log, lines = make(base={"service": "api"})
        child = log.child(request_id="r1", service="api-v2")
        child.log("info", "hit", extra=1)
        log.log("info", "plain")
        first, second = json.loads(lines[0]), json.loads(lines[1])
        self.assertEqual((first["service"], first["request_id"], first["extra"]), ("api-v2", "r1", 1))
        self.assertEqual(second["service"], "api")
        self.assertNotIn("request_id", second)

    def test_reserved_fields_cannot_be_overridden(self):
        log, lines = make()
        log.log("info", "real", ts=1, level="debug", msg="fake")
        record = json.loads(lines[0])
        self.assertEqual((record["ts"], record["level"], record["msg"]), (1700000000, "info", "real"))


if __name__ == "__main__":
    unittest.main()
