import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

def broken_handler(args):
    raise RuntimeError("secret db password in message")


TOOLS = {
    "get_weather": {
        "params": {
            "city": {"type": "string", "required": True},
            "units": {"type": "string", "enum": ["c", "f"]},
            "days": {"type": "integer", "min": 1, "max": 7},
        },
        "handler": lambda args: {"city": args["city"], "temp": 21},
    },
    "broken": {"params": {}, "handler": broken_handler},
}


def call(name, arguments):
    return lesson.validate_tool_call({"name": name, "arguments": arguments}, TOOLS)


class ValidateTest(unittest.TestCase):
    def test_valid_calls(self):
        self.assertEqual(call("get_weather", {"city": "Oslo", "days": 3}), {"ok": True, "args": {"city": "Oslo", "days": 3}})
        self.assertEqual(call("get_weather", '{"city":"Oslo","units":"c"}'), {"ok": True, "args": {"city": "Oslo", "units": "c"}})

    def test_unknown_tools(self):
        for name in ("rm_rf", "toString", "__proto__", "constructor", None, 5):
            self.assertEqual(call(name, {}), {"ok": False, "errors": {"tool": "unknown_tool"}}, name)

    def test_arguments_must_be_an_object(self):
        for args in ("{nope", "[1]", "null", '"x"', None, [1], 5):
            self.assertEqual(call("broken", args), {"ok": False, "errors": {"arguments": "invalid_json"}}, args)

    def test_argument_errors_are_reported_together(self):
        self.assertEqual(call("get_weather", {"units": "k", "days": 1.5, "extra": 1}), {
            "ok": False,
            "errors": {"city": "required", "units": "enum", "days": "type", "extra": "unknown_argument"},
        })
        self.assertEqual(call("get_weather", {"city": "x", "days": 0})["errors"], {"days": "min"})
        self.assertEqual(call("get_weather", {"city": "x", "days": 8})["errors"], {"days": "max"})
        self.assertEqual(call("get_weather", {"city": 5})["errors"], {"city": "type"})
        self.assertEqual(call("get_weather", {"city": "x", "days": "3"})["errors"], {"days": "type"})
        self.assertEqual(call("get_weather", {"city": "x", "days": True})["errors"], {"days": "type"})


def scripted(*replies):
    seen, state = [], {"i": 0}

    def model(messages):
        seen.append(messages)
        reply = replies[min(state["i"], len(replies) - 1)]
        state["i"] += 1
        return reply

    model.seen = seen
    return model


class AgentTest(unittest.TestCase):
    def test_direct_answer(self):
        r = lesson.run_agent(scripted({"type": "final", "content": "hi"}), TOOLS, "hello")
        self.assertEqual(r, {"status": "done", "output": "hi", "messages": [{"role": "user", "content": "hello"}], "steps": 1})

    def test_tool_call_then_answer(self):
        model = scripted({"type": "tool_call", "name": "get_weather", "arguments": '{"city":"Oslo"}'}, {"type": "final", "content": "21 degrees"})
        r = lesson.run_agent(model, TOOLS, "weather?")
        self.assertEqual((r["status"], r["steps"]), ("done", 2))
        self.assertEqual(r["messages"][1:], [
            {"role": "assistant", "tool_call": {"name": "get_weather", "arguments": '{"city":"Oslo"}'}},
            {"role": "tool", "name": "get_weather", "result": {"city": "Oslo", "temp": 21}},
        ])
        self.assertEqual(len(model.seen[1]), 3)

    def test_model_receives_a_copy(self):
        model = scripted({"type": "tool_call", "name": "get_weather", "arguments": {"city": "x"}}, {"type": "final", "content": "ok"})
        lesson.run_agent(model, TOOLS, "q")
        self.assertEqual(len(model.seen[0]), 1)

    def test_invalid_calls_are_not_executed(self):
        called = []
        tools = {"t": {"params": {"n": {"type": "integer", "required": True}}, "handler": lambda a: called.append(a)}}
        model = scripted(
            {"type": "tool_call", "name": "t", "arguments": {"n": "ten"}},
            {"type": "tool_call", "name": "nope", "arguments": {}},
            {"type": "final", "content": "gave up"},
        )
        r = lesson.run_agent(model, tools, "x")
        self.assertEqual(called, [])
        self.assertEqual(r["messages"][2], {"role": "tool", "name": "t", "error": {"n": "type"}})
        self.assertEqual(r["messages"][4], {"role": "tool", "name": "nope", "error": {"tool": "unknown_tool"}})
        self.assertEqual(r["status"], "done")

    def test_handler_failures_do_not_leak_messages(self):
        model = scripted({"type": "tool_call", "name": "broken", "arguments": {}}, {"type": "final", "content": "sorry"})
        r = lesson.run_agent(model, TOOLS, "x")
        self.assertEqual(r["messages"][2], {"role": "tool", "name": "broken", "error": {"handler": "failed"}})
        self.assertNotIn("secret", str(r["messages"]))

    def test_runaway_loop_stops(self):
        model = scripted({"type": "tool_call", "name": "get_weather", "arguments": {"city": "x"}})
        r = lesson.run_agent(model, TOOLS, "x", max_steps=3)
        self.assertEqual((r["status"], r["steps"], len(model.seen)), ("max_steps", 3, 3))

    def test_bad_model_reply(self):
        r = lesson.run_agent(scripted({"type": "banana"}), TOOLS, "x")
        self.assertEqual((r["status"], r["reason"]), ("error", "bad_model_reply"))
        self.assertEqual(lesson.run_agent(scripted(None), TOOLS, "x")["status"], "error")


if __name__ == "__main__":
    unittest.main()
