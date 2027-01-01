import json
import math
import os
import socket
import sys
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))
import llm_client as m  # noqa: E402

# ------------------------------------------------------------------ scripted fake server
# Test infrastructure, not part of the exercise.


class Request:
    def __init__(self, method, path, headers, body):
        self.method, self.path, self.headers, self.body = method, path, headers, body


class _Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):
        pass

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
            text = self.rfile.read(length).decode("utf-8")
            record = Request(
                self.command, self.path, {k.lower(): v for k, v in self.headers.items()}, json.loads(text) if text else None
            )
            step = self.server.next_step(record)
            self.respond(step)
        except OSError:
            self.close_connection = True

    def destroy(self):
        self.close_connection = True
        try:
            self.connection.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass

    def respond(self, step):
        stop = self.server.stopped
        if step.get("hang"):
            self.close_connection = True
            stop.wait(10)
            return
        if step.get("destroy"):
            self.destroy()
            return
        if "sse" in step:
            self.send_response(step.get("status", 200))
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Transfer-Encoding", "chunked")
            for k, v in step.get("headers", {}).items():
                self.send_header(k, v)
            self.end_headers()
            for piece in step["sse"]:
                if piece == "__DESTROY__":
                    self.destroy()
                    return
                if piece == "__HANG__":
                    self.close_connection = True
                    stop.wait(10)
                    return
                data = piece if isinstance(piece, bytes) else piece.encode("utf-8")
                self.wfile.write(f"{len(data):x}\r\n".encode() + data + b"\r\n")
                stop.wait(step.get("gap", 0.002))
            self.wfile.write(b"0\r\n\r\n")
            return
        body = step["raw"].encode() if "raw" in step else json.dumps(step.get("json", {}), separators=(",", ":")).encode()
        self.send_response(step.get("status", 200))
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        for k, v in step.get("headers", {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)


class FakeLlm(ThreadingHTTPServer):
    daemon_threads = True
    block_on_close = False

    def __init__(self, script):
        super().__init__(("127.0.0.1", 0), _Handler)
        self.script = script
        self.requests = []
        self.index = 0
        self.lock = threading.Lock()
        self.stopped = threading.Event()
        self.thread = threading.Thread(target=self.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
        self.thread.start()

    @property
    def base_url(self):
        return f"http://127.0.0.1:{self.server_address[1]}"

    def next_step(self, record):
        with self.lock:
            self.requests.append(record)
            if callable(self.script):
                return self.script(record, len(self.requests) - 1)
            step = self.script[min(self.index, len(self.script) - 1)]
            self.index += 1
            return step

    def close(self):
        self.stopped.set()
        self.shutdown()
        self.server_close()
        self.thread.join(5)


def reply(content, **extra):
    return {
        "json": {
            "id": "x",
            "choices": [{"index": 0, "message": {"role": "assistant", "content": content}, "finish_reason": "stop"}],
            "usage": {"prompt_tokens": 5, "completion_tokens": 3, "total_tokens": 8},
            **extra,
        }
    }


def tool_reply(calls, content=None):
    out = []
    for i, c in enumerate(calls):
        args = c["arguments"] if isinstance(c["arguments"], str) else json.dumps(c["arguments"], separators=(",", ":"))
        out.append({"id": c.get("id", f"call_{i + 1}"), "type": "function", "function": {"name": c["name"], "arguments": args}})
    return {
        "json": {"choices": [{"index": 0, "message": {"role": "assistant", "content": content, "tool_calls": out}, "finish_reason": "tool_calls"}]}
    }


def error(status, message, headers=None):
    return {"status": status, "headers": headers or {}, "json": {"error": {"message": message, "type": "test"}}}


def sse_data(obj):
    return f"data: {obj if isinstance(obj, str) else json.dumps(obj, separators=(',', ':'), ensure_ascii=False)}\n\n"


def delta(d, finish=None):
    choice = {"index": 0, "delta": d}
    if finish:
        choice["finish_reason"] = finish
    return sse_data({"choices": [choice]})


DONE = "data: [DONE]\n\n"


def user(content):
    return [{"role": "user", "content": content}]


def one_by_one(data: bytes):
    for i in range(len(data)):
        yield data[i : i + 1]


class Base(unittest.TestCase):
    def fake(self, script):
        server = FakeLlm(script)
        self.addCleanup(server.close)
        return server

    def client(self, server, **options):
        sleeps = []
        options.setdefault("timeout", 2.0)
        c = m.LlmClient(server.base_url, "sk-test", "test-model", sleep=sleeps.append, **options)
        c.sleeps = sleeps
        return c

    def assertLlmError(self, ctx, code=None, status=None, message=None):
        err = ctx.exception
        self.assertIsInstance(err, m.LlmError)
        if code is not None:
            self.assertEqual(err.code, code)
        if status is not None:
            self.assertEqual(err.status, status)
        if message is not None:
            self.assertRegex(str(err), message)


# ------------------------------------------------------------------ SSE parser


class ParseSseTest(unittest.TestCase):
    def test_basic_events_default_event_name_ids(self):
        events = list(m.parse_sse([b"data: one\n\nevent: ping\ndata: two\nid: 7\n\n"]))
        self.assertEqual(events, [m.SseEvent("message", "one", None), m.SseEvent("ping", "two", "7")])

    def test_multi_line_data_one_leading_space_comments_unknown_fields(self):
        text = ": keep-alive\ndata:  two spaces\ndata:no-space\nretry: 5000\nfoo: bar\ndata\n\n"
        self.assertEqual(list(m.parse_sse([text])), [m.SseEvent("message", " two spaces\nno-space\n", None)])

    def test_empty_data_line_is_dispatched_no_data_is_not(self):
        self.assertEqual([e.data for e in m.parse_sse(["data:\n\n"])], [""])
        self.assertEqual(list(m.parse_sse(["event: x\n\n: comment\n\n"])), [])

    def test_line_endings_including_crlf_split_across_chunks(self):
        for nl in ["\n", "\r\n", "\r"]:
            text = f"data: a{nl}data: b{nl}{nl}data: c{nl}{nl}"
            self.assertEqual([e.data for e in m.parse_sse([text])], ["a\nb", "c"], repr(nl))
        self.assertEqual([e.data for e in m.parse_sse(["data: x\r", "\n\r", "\ndata: y\r\n\r\n"])], ["x", "y"])

    def test_any_chunking_gives_the_same_events_even_one_byte_at_a_time(self):
        text = 'data: {"a":1}\n\nevent: e\ndata: héllo ✓ 🙂\n\n: c\ndata: last\n\n'
        whole = list(m.parse_sse([text]))
        self.assertEqual(len(whole), 3)
        self.assertEqual(list(m.parse_sse(one_by_one(text.encode("utf-8")))), whole)
        self.assertEqual(whole[1].data, "héllo ✓ 🙂")

    def test_accepts_generators_strings_bytes_bytearrays(self):
        def gen():
            yield "data: a\n\n"
            yield bytearray(b"data: b\n\n")
            yield b"data: c\n\n"

        self.assertEqual([e.data for e in m.parse_sse(gen())], ["a", "b", "c"])

    def test_partial_event_at_end_discarded_bom_ignored(self):
        self.assertEqual([e.data for e in m.parse_sse(["data: done\n\ndata: cut off"])], ["done"])
        self.assertEqual([e.data for e in m.parse_sse([b"\xef\xbb\xbfdata: x\n\n"])], ["x"])


# ------------------------------------------------------------------ complete()


class CompleteTest(Base):
    def test_request_shape_and_parsed_response(self):
        server = self.fake([reply("Hello there")])
        out = self.client(server).complete(user("Hi"), temperature=0.2, max_tokens=50)
        self.assertEqual(out.content, "Hello there")
        self.assertEqual(out.finish_reason, "stop")
        self.assertEqual(out.usage, {"prompt_tokens": 5, "completion_tokens": 3, "total_tokens": 8})
        self.assertEqual(out.tool_calls, [])
        req = server.requests[0]
        self.assertEqual(req.method, "POST")
        self.assertEqual(req.path, "/v1/chat/completions")
        self.assertEqual(req.headers["authorization"], "Bearer sk-test")
        self.assertRegex(req.headers["content-type"], r"application/json")
        self.assertEqual(
            req.body, {"model": "test-model", "messages": user("Hi"), "stream": False, "temperature": 0.2, "max_tokens": 50}
        )

    def test_optional_fields_omitted_and_trailing_slash_ok(self):
        server = self.fake([reply("x")])
        self.client(server).complete(user("Hi"))
        self.assertEqual(sorted(server.requests[0].body), ["messages", "model", "stream"])
        server2 = self.fake([reply("x")])
        c = m.LlmClient(server2.base_url + "/", "k", "mm", sleep=lambda s: None, timeout=2.0)
        c.complete(user("Hi"))
        self.assertEqual(server2.requests[0].path, "/v1/chat/completions")

    def test_tools_sent_as_function_definitions_without_implementation(self):
        server = self.fake([reply("x")])
        params = {"type": "object", "properties": {"a": {"type": "number"}}}
        tools = {"add": m.Tool(description="Add", parameters=params, fn=lambda a, c: 1)}
        self.client(server).complete(user("Hi"), tools=tools)
        self.assertEqual(
            server.requests[0].body["tools"],
            [{"type": "function", "function": {"name": "add", "description": "Add", "parameters": params}}],
        )

    def test_tool_calls_parsed_bad_argument_json_kept_raw(self):
        server = self.fake(
            [tool_reply([{"id": "c1", "name": "add", "arguments": {"a": 1, "b": 2}}, {"id": "c2", "name": "broken", "arguments": '{"a": '}])]
        )
        out = self.client(server).complete(user("Hi"))
        self.assertEqual(out.content, "")
        self.assertEqual(out.finish_reason, "tool_calls")
        self.assertEqual(
            out.tool_calls,
            [
                m.ToolCall("c1", "add", {"a": 1, "b": 2}, '{"a":1,"b":2}'),
                m.ToolCall("c2", "broken", None, '{"a": '),
            ],
        )

    def test_429_honors_retry_after_503_uses_backoff(self):
        server = self.fake([error(429, "slow down", {"Retry-After": "2"}), error(503, "overloaded"), reply("finally")])
        c = self.client(server, max_retries=3)
        self.assertEqual(c.complete(user("Hi")).content, "finally")
        self.assertEqual(c.sleeps, [2.0, 1.0])
        self.assertEqual(len(server.requests), 3)

    def test_backoff_doubles_from_500ms_retry_after_capped_at_60s(self):
        server = self.fake(
            [error(500, "a"), error(502, "b"), error(504, "c"), error(429, "d", {"Retry-After": "3600"}), reply("ok")]
        )
        c = self.client(server, max_retries=4)
        c.complete(user("x"))
        self.assertEqual(c.sleeps, [0.5, 1.0, 2.0, 60.0])

    def test_gives_up_after_max_retries_with_last_error(self):
        server = self.fake([error(503, "still down")])
        c = self.client(server, max_retries=2)
        with self.assertRaises(m.LlmError) as ctx:
            c.complete(user("Hi"))
        self.assertLlmError(ctx, "http_error", 503, "still down")
        self.assertEqual(len(server.requests), 3)
        self.assertEqual(len(c.sleeps), 2)

    def test_other_4xx_fail_immediately_with_server_message(self):
        for status in [400, 401, 403, 404, 422]:
            server = self.fake([error(status, f"bad thing {status}")])
            c = self.client(server)
            with self.assertRaises(m.LlmError) as ctx:
                c.complete(user("Hi"))
            self.assertLlmError(ctx, "http_error", status, f"bad thing {status}")
            self.assertEqual(len(server.requests), 1, f"status {status} must not be retried")
            self.assertEqual(c.sleeps, [])

    def test_non_json_error_bodies_still_useful(self):
        server = self.fake([{"status": 502, "raw": "<html>Bad gateway</html>"}])
        with self.assertRaises(m.LlmError) as ctx:
            self.client(server, max_retries=0).complete(user("Hi"))
        self.assertLlmError(ctx, status=502, message="Bad gateway")

    def test_network_failures_are_retried(self):
        server = self.fake([{"destroy": True}, reply("recovered")])
        c = self.client(server)
        self.assertEqual(c.complete(user("Hi")).content, "recovered")
        self.assertEqual(c.sleeps, [0.5])
        dead = self.fake([{"destroy": True}])
        with self.assertRaises(m.LlmError) as ctx:
            self.client(dead, max_retries=1).complete(user("Hi"))
        self.assertLlmError(ctx, "network")

    def test_bad_response_is_not_retried(self):
        for step in [{"json": {"choices": []}}, {"json": {"nothing": True}}, {"raw": "not json at all"}]:
            server = self.fake([step])
            with self.assertRaises(m.LlmError) as ctx:
                self.client(server).complete(user("Hi"))
            self.assertLlmError(ctx, "bad_response")
            self.assertEqual(len(server.requests), 1)

    def test_timeouts_reported_as_timeout_and_retried(self):
        server = self.fake([{"hang": True}, reply("second time lucky")])
        c = self.client(server, timeout=0.1)
        self.assertEqual(c.complete(user("Hi")).content, "second time lucky")
        stuck = self.fake([{"hang": True}])
        started = time.monotonic()
        with self.assertRaises(m.LlmError) as ctx:
            self.client(stuck, timeout=0.08, max_retries=1).complete(user("Hi"))
        self.assertLlmError(ctx, "timeout")
        self.assertLess(time.monotonic() - started, 1.5)

    def test_caller_can_cancel_and_cancels_are_never_retried(self):
        server = self.fake([{"hang": True}])
        cancel = threading.Event()
        c = self.client(server, timeout=5.0, max_retries=3)
        timer = threading.Timer(0.05, cancel.set)
        self.addCleanup(timer.cancel)
        timer.start()
        with self.assertRaises(m.LlmError) as ctx:
            c.complete(user("Hi"), cancel=cancel)
        self.assertLlmError(ctx, "aborted")
        self.assertEqual(len(server.requests), 1)
        with self.assertRaises(m.LlmError) as ctx:
            c.complete(user("Hi"), cancel=cancel)
        self.assertLlmError(ctx, "aborted")
        self.assertEqual(len(server.requests), 1, "an already-cancelled event must not send a request")


# ------------------------------------------------------------------ stream()


class StreamTest(Base):
    def test_text_deltas_then_done(self):
        server = self.fake(
            [{"sse": [delta({"role": "assistant", "content": ""}), delta({"content": "Hel"}), delta({"content": "lo"}), delta({}, "stop"), DONE]}]
        )
        events = list(self.client(server).stream(user("Hi")))
        self.assertEqual(events[:-1], [m.TextDelta("Hel"), m.TextDelta("lo")])
        self.assertEqual(events[-1], m.StreamDone(m.StreamMessage("Hello", []), "stop"))
        self.assertIs(server.requests[0].body["stream"], True)

    def test_events_split_at_arbitrary_byte_boundaries(self):
        payload = (delta({"content": "héllo ✓ 🙂"}) + delta({}, "stop") + DONE).encode("utf-8")
        pieces = [payload[i : i + 3] for i in range(0, len(payload), 3)]
        server = self.fake([{"sse": pieces, "gap": 0}])
        events = list(self.client(server).stream(user("Hi")))
        self.assertEqual("".join(e.delta for e in events if isinstance(e, m.TextDelta)), "héllo ✓ 🙂")
        self.assertEqual(events[-1].message.content, "héllo ✓ 🙂")

    def test_assembles_tool_calls_from_fragments(self):
        def tc(*calls):
            return delta({"tool_calls": list(calls)}, None)

        server = self.fake(
            [
                {
                    "sse": [
                        tc({"index": 0, "id": "call_a", "type": "function", "function": {"name": "add", "arguments": ""}}),
                        tc({"index": 0, "function": {"arguments": '{"a":'}}),
                        tc({"index": 1, "id": "call_b", "function": {"name": "echo", "arguments": '{"t'}}),
                        tc({"index": 0, "function": {"arguments": '1,"b":2}'}}),
                        delta({"tool_calls": [{"index": 1, "function": {"arguments": 'ext":"hi"}'}}]}, "tool_calls"),
                        DONE,
                    ]
                }
            ]
        )
        done = list(self.client(server).stream(user("Hi")))[-1]
        self.assertEqual(done.finish_reason, "tool_calls")
        self.assertEqual(
            done.message.tool_calls,
            [
                m.ToolCall("call_a", "add", {"a": 1, "b": 2}, '{"a":1,"b":2}'),
                m.ToolCall("call_b", "echo", {"text": "hi"}, '{"text":"hi"}'),
            ],
        )

    def test_comments_usage_chunks_and_finish_reason_without_done(self):
        server = self.fake(
            [{"sse": [": ping\n\n", delta({"content": "a"}), sse_data({"choices": [], "usage": {"total_tokens": 9}}), delta({}, "length")]}]
        )
        events = list(self.client(server).stream(user("Hi")))
        self.assertEqual(events[-1], m.StreamDone(m.StreamMessage("a", []), "length", {"total_tokens": 9}))

    def test_error_event_mid_stream_raises_stream_error_after_earlier_text(self):
        server = self.fake([{"sse": [delta({"content": "partial"}), sse_data({"error": {"message": "model overloaded"}})]}])
        seen = []
        with self.assertRaises(m.LlmError) as ctx:
            for e in self.client(server).stream(user("Hi")):
                seen.append(e)
        self.assertLlmError(ctx, "stream_error", message="overloaded")
        self.assertEqual(seen, [m.TextDelta("partial")])

    def test_connection_cut_mid_stream_is_never_a_silent_success(self):
        server = self.fake([{"sse": [delta({"content": "half an ans"}), "__DESTROY__"]}])
        with self.assertRaises(m.LlmError) as ctx:
            list(self.client(server).stream(user("Hi")))
        self.assertIn(ctx.exception.code, ["stream_truncated", "network"])
        clean = self.fake([{"sse": [delta({"content": "cut"})]}])
        with self.assertRaises(m.LlmError) as ctx:
            list(self.client(clean).stream(user("Hi")))
        self.assertLlmError(ctx, "stream_truncated")

    def test_http_errors_before_the_body_are_retried_like_complete(self):
        server = self.fake([error(429, "busy", {"Retry-After": "1"}), {"sse": [delta({"content": "ok"}), delta({}, "stop"), DONE]}])
        c = self.client(server)
        events = list(c.stream(user("Hi")))
        self.assertEqual(events[-1].message.content, "ok")
        self.assertEqual(c.sleeps, [1.0])
        bad = self.fake([error(401, "bad key")])
        with self.assertRaises(m.LlmError) as ctx:
            list(self.client(bad).stream(user("Hi")))
        self.assertLlmError(ctx, status=401)

    def test_cancelling_stops_the_generator(self):
        server = self.fake([{"sse": [delta({"content": "one"}), "__HANG__"]}])
        cancel = threading.Event()
        seen = []
        with self.assertRaises(m.LlmError) as ctx:
            for e in self.client(server).stream(user("Hi"), cancel=cancel):
                seen.append(e)
                cancel.set()
        self.assertLlmError(ctx, "aborted")
        self.assertEqual(seen, [m.TextDelta("one")])

    def test_timeout_covers_connecting_not_the_whole_answer(self):
        server = self.fake(
            [{"sse": [delta({"content": "a"}), delta({"content": "b"}), delta({"content": "c"}), delta({}, "stop"), DONE], "gap": 0.06}]
        )
        events = list(self.client(server, timeout=0.15).stream(user("Hi")))
        self.assertEqual(events[-1].message.content, "abc")


# ------------------------------------------------------------------ agent loop


def make_tools(**extra):
    tools = {
        "add": m.Tool(
            description="Add two numbers",
            parameters={"type": "object", "properties": {"a": {"type": "number"}, "b": {"type": "number"}}},
            fn=lambda args, cancel: {"sum": args["a"] + args["b"]},
        ),
        "echo": m.Tool(description="Echo text", parameters={"type": "object"}, fn=lambda args, cancel: args["text"]),
    }
    tools.update(extra)
    return tools


class AgentTest(Base):
    def test_one_tool_round_trip_then_final_answer(self):
        server = self.fake([tool_reply([{"id": "call_1", "name": "add", "arguments": {"a": 2, "b": 3}}]), reply("The sum is 5.")])
        result = m.run_agent(self.client(server), user("What is 2+3?"), make_tools())
        self.assertEqual(result.content, "The sum is 5.")
        self.assertEqual(result.steps, 2)
        self.assertEqual([x["role"] for x in result.messages], ["user", "assistant", "tool", "assistant"])
        self.assertEqual(
            result.messages[1]["tool_calls"],
            [{"id": "call_1", "type": "function", "function": {"name": "add", "arguments": '{"a":2,"b":3}'}}],
        )
        self.assertEqual(result.messages[2], {"role": "tool", "tool_call_id": "call_1", "content": '{"sum":5}'})
        second = server.requests[1].body["messages"]
        self.assertEqual([x["role"] for x in second], ["user", "assistant", "tool"])
        self.assertEqual(second[2]["tool_call_id"], "call_1")
        self.assertEqual(len(server.requests[0].body["tools"]), 2)

    def test_several_calls_run_in_order_strings_not_requoted(self):
        order = []

        def echo(args, cancel):
            order.append(args["text"])
            return args["text"]

        tools = make_tools(echo=m.Tool(description="e", fn=echo))
        server = self.fake(
            [tool_reply([{"id": "a", "name": "echo", "arguments": {"text": "first"}}, {"id": "b", "name": "echo", "arguments": {"text": "second"}}]), reply("done")]
        )
        result = m.run_agent(self.client(server), user("go"), tools)
        self.assertEqual(order, ["first", "second"])
        self.assertEqual([[x["tool_call_id"], x["content"]] for x in result.messages if x["role"] == "tool"], [["a", "first"], ["b", "second"]])

    def test_tool_failures_reported_to_the_model_and_loop_continues(self):
        def boom(args, cancel):
            raise RuntimeError("database is down")

        tools = make_tools(boom=m.Tool(description="fails", fn=boom))
        server = self.fake(
            [
                tool_reply(
                    [
                        {"id": "1", "name": "boom", "arguments": {}},
                        {"id": "2", "name": "nope", "arguments": {}},
                        {"id": "3", "name": "add", "arguments": '{"a": '},
                        {"id": "4", "name": "add", "arguments": "[1,2]"},
                    ]
                ),
                reply("recovered"),
            ]
        )
        result = m.run_agent(self.client(server), user("go"), tools)
        self.assertEqual(result.content, "recovered")
        errors = [json.loads(x["content"])["error"] for x in result.messages if x["role"] == "tool"]
        self.assertRegex(errors[0], r"database is down")
        self.assertNotRegex(errors[0], r"Traceback|File \"")
        self.assertRegex(errors[1], r"unknown tool: nope")
        self.assertRegex(errors[2], r"invalid arguments")
        self.assertRegex(errors[3], r"invalid arguments")

    def test_tool_names_cannot_reach_inherited_attributes(self):
        names = ["constructor", "__proto__", "__class__", "get", "keys"]
        server = self.fake([tool_reply([{"id": str(i), "name": n, "arguments": {}} for i, n in enumerate(names)]), reply("ok")])
        result = m.run_agent(self.client(server), user("go"), make_tools())
        outputs = [x["content"] for x in result.messages if x["role"] == "tool"]
        self.assertEqual(len(outputs), len(names))
        self.assertTrue(all("unknown tool" in o for o in outputs))

    def test_oversized_tool_output_is_truncated(self):
        tools = make_tools(big=m.Tool(description="big", fn=lambda a, c: "x" * 500))
        server = self.fake([tool_reply([{"id": "1", "name": "big", "arguments": {}}]), reply("ok")])
        result = m.run_agent(self.client(server), user("go"), tools, max_tool_output=100)
        out = next(x for x in result.messages if x["role"] == "tool")["content"]
        self.assertEqual(out, "x" * 100 + "…[truncated]")

    def test_model_that_never_stops_hits_max_steps(self):
        server = self.fake([tool_reply([{"id": "loop", "name": "add", "arguments": {"a": 1, "b": 1}}])])
        with self.assertRaises(m.LlmError) as ctx:
            m.run_agent(self.client(server), user("go"), make_tools(), max_steps=3)
        self.assertLlmError(ctx, "max_steps")
        self.assertEqual(len(server.requests), 3)

    def test_does_not_mutate_callers_messages_and_passes_cancel_to_tools(self):
        messages = user("go")
        copy = json.loads(json.dumps(messages))
        seen = []

        def add(args, cancel):
            seen.append(cancel)
            return 1

        tools = make_tools(add=m.Tool(description="a", fn=add))
        cancel = threading.Event()
        server = self.fake([tool_reply([{"name": "add", "arguments": {"a": 1, "b": 2}}]), reply("done")])
        m.run_agent(self.client(server), messages, tools, cancel=cancel)
        self.assertEqual(messages, copy)
        self.assertEqual(len(seen), 1)
        self.assertIs(seen[0], cancel)

    def test_client_errors_propagate(self):
        server = self.fake([error(401, "invalid api key")])
        with self.assertRaises(m.LlmError) as ctx:
            m.run_agent(self.client(server), user("go"), make_tools())
        self.assertLlmError(ctx, status=401)


# ------------------------------------------------------------------ context budget


def msg(role, content, **extra):
    return {"role": role, "content": content, **extra}


def tokens(message):
    return len(str(message.get("content") or ""))


class TrimTest(unittest.TestCase):
    def test_everything_fits(self):
        messages = [msg("system", "sys"), msg("user", "a"), msg("assistant", "b"), msg("user", "c")]
        out = m.trim_to_budget(messages, 1000, tokens)
        self.assertEqual(out, messages)
        self.assertIsNot(out, messages, "returns a new list")

    def test_keeps_system_and_most_recent_messages_that_fit(self):
        messages = [
            msg("system", "S" * 10),
            msg("user", "u" * 30),
            msg("assistant", "a" * 30),
            msg("user", "q" * 30),
            msg("assistant", "r" * 30),
        ]
        out = m.trim_to_budget(messages, 80, tokens)
        self.assertEqual([x["role"] for x in out], ["system", "user", "assistant"])
        self.assertEqual(out[1]["content"][0], "q")

    def test_tool_calls_and_results_kept_or_dropped_together(self):
        call = msg("assistant", "", tool_calls=[{"id": "1"}, {"id": "2"}])
        messages = [
            msg("system", "s"),
            msg("user", "u" * 40),
            call,
            msg("tool", "r" * 20, tool_call_id="1"),
            msg("tool", "r" * 20, tool_call_id="2"),
            msg("user", "now"),
        ]
        tight = m.trim_to_budget(messages, 1 + 3 + 40 - 1, tokens)  # no room for the tool group
        self.assertEqual([x["role"] for x in tight], ["system", "user"])
        roomy = m.trim_to_budget(messages, 1 + 3 + 40 + 20, tokens)
        self.assertEqual([x["role"] for x in roomy], ["system", "assistant", "tool", "tool", "user"])
        for budget in [4, 10, 30, 50, 70, 100]:
            try:
                out = m.trim_to_budget(messages, budget, tokens)
            except m.LlmError:
                continue
            n_tools = sum(1 for x in out if x["role"] == "tool")
            self.assertIn(n_tools, (0, 2), f"budget {budget} split a tool group")
            if n_tools:
                self.assertTrue(any(x is call for x in out))

    def test_throws_when_the_essentials_do_not_fit(self):
        with self.assertRaises(m.LlmError) as ctx:
            m.trim_to_budget([msg("system", "x" * 50), msg("user", "hi")], 20, tokens)
        self.assertEqual(ctx.exception.code, "context_too_large")
        with self.assertRaises(m.LlmError) as ctx:
            m.trim_to_budget([msg("user", "x" * 50)], 10, tokens)
        self.assertEqual(ctx.exception.code, "context_too_large")

    def test_default_token_estimate_is_chars_over_4_rounded_up_plus_4(self):
        messages = [msg("user", "a" * 40), msg("user", "b" * 40), msg("user", "c" * 40)]
        self.assertEqual(len(m.trim_to_budget(messages, 28, None)), 2)  # each message costs 14
        self.assertEqual(len(m.trim_to_budget(messages, 27)), 1)
        self.assertEqual(len(m.trim_to_budget([msg("user", "a" * 41)], 15)), 1)  # ceil(41/4)+4 = 15
        self.assertEqual(math.ceil(41 / 4) + 4, 15)


# ------------------------------------------------------------------ structured output


class ExtractJsonTest(unittest.TestCase):
    def test_plain_fenced_embedded_and_nested_forms(self):
        self.assertEqual(m.extract_json('{"a":1}'), {"a": 1})
        self.assertEqual(m.extract_json("  [1, 2, 3]\n"), [1, 2, 3])
        self.assertEqual(
            m.extract_json('Sure! Here you go:\n```json\n{"name": "x", "tags": ["a"]}\n```\nAnything else?'),
            {"name": "x", "tags": ["a"]},
        )
        self.assertEqual(m.extract_json('```\n{"plain": true}\n```'), {"plain": True})
        self.assertEqual(
            m.extract_json('The answer is {"ok": true, "n": {"deep": [1, {"x": "}"}]}} as requested.'),
            {"ok": True, "n": {"deep": [1, {"x": "}"}]}},
        )
        self.assertEqual(m.extract_json("Result: [1, 2] done"), [1, 2])

    def test_braces_in_strings_and_escaped_quotes(self):
        self.assertEqual(
            m.extract_json('text {"msg": "a \\"quoted\\" } brace", "n": 1} tail'), {"msg": 'a "quoted" } brace', "n": 1}
        )

    def test_skips_invalid_candidates_and_throws_when_none(self):
        self.assertEqual(m.extract_json('```json\n{broken\n```\nand also ```json\n{"fixed": 1}\n```'), {"fixed": 1})
        self.assertEqual(m.extract_json('{not json} but {"real": true}'), {"real": True})
        for bad in ["no json here", "", "{unclosed", "```json\nnope\n```", "just {braces} words"]:
            with self.assertRaises(m.LlmError, msg=repr(bad)) as ctx:
                m.extract_json(bad)
            self.assertEqual(ctx.exception.code, "no_json", repr(bad))


def person(v):
    if not isinstance(v, dict):
        return m.Invalid(["name must be a string", "age must be an integer"])
    errors = []
    if not isinstance(v.get("name"), str):
        errors.append("name must be a string")
    if not isinstance(v.get("age"), int) or isinstance(v.get("age"), bool):
        errors.append("age must be an integer")
    return m.Invalid(errors) if errors else m.Valid(v)


class GenerateStructuredTest(Base):
    def test_valid_output_on_first_try(self):
        server = self.fake([reply('```json\n{"name":"Ada","age":36}\n```')])
        out = m.generate_structured(self.client(server), user("Give me a person"), person)
        self.assertEqual(out, m.StructuredResult({"name": "Ada", "age": 36}, 1))
        self.assertEqual(len(server.requests), 1)

    def test_invalid_output_is_repaired_with_validator_errors(self):
        server = self.fake([reply('{"name":"Ada","age":"thirty-six"}'), reply("I could not format that."), reply('{"name":"Ada","age":36}')])
        out = m.generate_structured(self.client(server), user("Give me a person"), person)
        self.assertEqual(out, m.StructuredResult({"name": "Ada", "age": 36}, 3))
        second = server.requests[1].body["messages"]
        self.assertEqual([x["role"] for x in second], ["user", "assistant", "user"])
        self.assertEqual(second[1]["content"], '{"name":"Ada","age":"thirty-six"}')
        self.assertEqual(
            second[2]["content"], "Your previous reply was invalid: age must be an integer. Reply with only the corrected JSON."
        )
        self.assertRegex(server.requests[2].body["messages"][-1]["content"], r"no JSON")

    def test_gives_up_after_max_repairs(self):
        server = self.fake([reply('{"name": 5}')])
        with self.assertRaises(m.LlmError) as ctx:
            m.generate_structured(self.client(server), user("x"), person, max_repairs=1)
        self.assertLlmError(ctx, "invalid_output")
        self.assertEqual(len(server.requests), 2)

    def test_transport_errors_not_swallowed_by_repair_loop(self):
        server = self.fake([error(401, "bad key")])
        with self.assertRaises(m.LlmError) as ctx:
            m.generate_structured(self.client(server), user("x"), person)
        self.assertLlmError(ctx, status=401)


if __name__ == "__main__":
    unittest.main()
