"""LLM API client: SSE parsing, streaming, tool calls, agent loop and reliability (reference)."""

from __future__ import annotations

import codecs
import email.utils
import http.client
import json
import re
import socket
import threading
import time
import urllib.parse
from collections.abc import Callable, Iterable, Iterator, Mapping
from dataclasses import dataclass, field
from typing import Any


class LlmError(Exception):
    """Failure with a machine-readable `code`.

    Codes: http_error, network, timeout, aborted, bad_response, stream_error,
    stream_truncated, max_steps, no_json, invalid_output, context_too_large.
    """

    def __init__(self, code: str, message: str = "", status: int | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.status = status


# ------------------------------------------------------------------ data types


@dataclass(frozen=True)
class SseEvent:
    event: str
    data: str
    id: str | None = None


@dataclass(frozen=True)
class ToolCall:
    id: str
    name: str
    arguments: dict[str, Any] | None  # None when the model wrote invalid JSON
    raw_arguments: str


@dataclass(frozen=True)
class Completion:
    content: str
    tool_calls: list[ToolCall]
    finish_reason: str | None
    usage: dict[str, Any] | None = None


@dataclass(frozen=True)
class TextDelta:
    delta: str


@dataclass(frozen=True)
class StreamMessage:
    content: str
    tool_calls: list[ToolCall]


@dataclass(frozen=True)
class StreamDone:
    message: StreamMessage
    finish_reason: str | None
    usage: dict[str, Any] | None = None


@dataclass(frozen=True)
class Tool:
    """A tool the model may call. `fn(arguments, cancel)` returns a str or a JSON-serializable value."""

    description: str
    fn: Callable[[dict[str, Any], threading.Event | None], Any]
    parameters: dict[str, Any] | None = None


@dataclass(frozen=True)
class AgentResult:
    content: str
    messages: list[dict[str, Any]]
    steps: int


@dataclass(frozen=True)
class Valid:
    value: Any


@dataclass(frozen=True)
class Invalid:
    errors: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class StructuredResult:
    value: Any
    attempts: int


# ------------------------------------------------------------------ SSE

_LINE_END = re.compile(r"\r\n|\n|\r")


def parse_sse(chunks: Iterable[bytes | str]) -> Iterator[SseEvent]:
    """Parse a Server-Sent Events stream. Yields one SseEvent per dispatched event."""
    decoder = codecs.getincrementaldecoder("utf-8")(errors="replace")
    buffer = ""
    first = True
    event_name: str | None = None
    event_id: str | None = None
    data: list[str] = []

    def consume(line: str) -> SseEvent | None:
        nonlocal event_name, event_id, data
        if line == "":
            out = SseEvent(event_name or "message", "\n".join(data), event_id) if data else None
            event_name, event_id, data = None, None, []
            return out
        if line.startswith(":"):
            return None
        colon = line.find(":")
        name = line if colon == -1 else line[:colon]
        value = "" if colon == -1 else line[colon + 1 :]
        if value.startswith(" "):
            value = value[1:]
        if name == "data":
            data.append(value)
        elif name == "event":
            event_name = value
        elif name == "id":
            event_id = value
        return None

    def drain(final: bool) -> Iterator[SseEvent]:
        nonlocal buffer
        pos = 0
        while True:
            m = _LINE_END.search(buffer, pos)
            if m is None:
                break
            if m.group() == "\r" and m.end() == len(buffer) and not final:
                break  # maybe the first half of \r\n
            ev = consume(buffer[pos : m.start()])
            pos = m.end()
            if ev is not None:
                yield ev
        buffer = buffer[pos:]

    for chunk in chunks:
        buffer += chunk if isinstance(chunk, str) else decoder.decode(bytes(chunk))
        if first and buffer:
            buffer = buffer.removeprefix("\ufeff")
            first = False
        yield from drain(False)
    buffer += decoder.decode(b"", final=True)
    yield from drain(True)


# ------------------------------------------------------------------ client

_RETRYABLE = frozenset({429, 500, 502, 503, 504})
_MAX_RETRY_AFTER = 60.0


def _parse_retry_after(header: str | None) -> float | None:
    """Seconds to wait from a Retry-After header (delay or HTTP date), capped at 60 s."""
    if not header:
        return None
    header = header.strip()
    if header.isascii() and header.isdigit():
        return min(float(int(header)), _MAX_RETRY_AFTER)
    try:
        when = email.utils.parsedate_to_datetime(header)
    except (TypeError, ValueError):
        return None
    return min(max(0.0, when.timestamp() - time.time()), _MAX_RETRY_AFTER)


def _reject_constant(name: str) -> Any:
    raise ValueError(name)


def _loads(text: str) -> Any:
    """json.loads that rejects NaN and Infinity, like JSON.parse."""
    return json.loads(text, parse_constant=_reject_constant)


def _make_tool_call(id: str, name: str, raw: str) -> ToolCall:
    parsed = None
    try:
        value = {} if raw == "" else _loads(raw)
        parsed = value if isinstance(value, dict) else None
    except ValueError:
        pass
    return ToolCall(id=id, name=name, arguments=parsed, raw_arguments=raw)


class _Guard:
    """Watches one attempt: enforces the deadline and the caller's cancel event by
    shutting the socket down, which unblocks any pending read."""

    def __init__(self, timeout: float, cancel: threading.Event | None) -> None:
        self._cancel = cancel
        self._deadline: float | None = time.monotonic() + timeout
        self._done = threading.Event()
        self._lock = threading.Lock()
        self._conn: http.client.HTTPConnection | None = None
        self.fired: str | None = None  # "timeout" or "aborted"
        self._thread = threading.Thread(target=self._watch, daemon=True)

    def start(self, conn: http.client.HTTPConnection) -> None:
        self._conn = conn
        self._thread.start()

    def disarm_deadline(self) -> None:
        with self._lock:
            self._deadline = None

    def close(self) -> None:
        self._done.set()
        if self._thread.ident is not None:
            self._thread.join()

    def _watch(self) -> None:
        while not self._done.wait(0.005):
            reason = None
            with self._lock:
                if self._cancel is not None and self._cancel.is_set():
                    reason = "aborted"
                elif self._deadline is not None and time.monotonic() >= self._deadline:
                    reason = "timeout"
                if reason:
                    self.fired = reason
            if reason:
                sock = self._conn.sock if self._conn else None
                if sock is not None:
                    try:
                        sock.shutdown(socket.SHUT_RDWR)
                    except OSError:
                        pass
                return


def _is_retryable(err: LlmError) -> bool:
    return err.code in ("network", "timeout") or (err.code == "http_error" and err.status in _RETRYABLE)


class LlmClient:
    """Client for an OpenAI-compatible chat completions API.

    `sleep(seconds)` and `timeout` (seconds, per attempt) are injectable.
    """

    def __init__(
        self,
        base_url: str,
        api_key: str,
        model: str,
        *,
        sleep: Callable[[float], None] = time.sleep,
        max_retries: int = 2,
        timeout: float = 30.0,
    ) -> None:
        self.api_key = api_key
        self.model = model
        self.sleep = sleep
        self.max_retries = max_retries
        self.timeout = timeout
        parts = urllib.parse.urlsplit(base_url)
        self._https = parts.scheme == "https"
        self._host = parts.hostname or ""
        self._port = parts.port
        self._path = parts.path.rstrip("/") + "/v1/chat/completions"

    # -- request building

    @staticmethod
    def _tool_defs(tools: Mapping[str, Tool] | None) -> list[dict[str, Any]] | None:
        if not tools:
            return None
        return [
            {
                "type": "function",
                "function": {
                    "name": name,
                    "description": t.description,
                    "parameters": t.parameters if t.parameters is not None else {"type": "object", "properties": {}},
                },
            }
            for name, t in tools.items()
        ]

    def _body(self, messages, tools, temperature, max_tokens, stream: bool) -> bytes:
        body: dict[str, Any] = {"model": self.model, "messages": messages, "stream": stream}
        defs = self._tool_defs(tools)
        if defs:
            body["tools"] = defs
        if temperature is not None:
            body["temperature"] = temperature
        if max_tokens is not None:
            body["max_tokens"] = max_tokens
        return json.dumps(body, ensure_ascii=False).encode("utf-8")

    def _connection(self) -> http.client.HTTPConnection:
        cls = http.client.HTTPSConnection if self._https else http.client.HTTPConnection
        return cls(self._host, self._port, timeout=self.timeout)

    # -- one HTTP exchange with retries

    def _exchange(self, payload: bytes, cancel, keep_open: bool, read):
        """POST `payload`, retrying transient failures. `read(response, guard)` handles a 2xx.

        Returns read's result; with keep_open it returns (result, conn, guard) and the caller
        must close both.
        """
        attempt = 0
        while True:
            attempt += 1
            if cancel is not None and cancel.is_set():
                raise LlmError("aborted", "request aborted")
            guard = _Guard(self.timeout, cancel)
            conn = self._connection()
            backoff = 0.5 * 2 ** (attempt - 1)
            failure: LlmError
            succeeded = False
            try:
                guard.start(conn)
                conn.request(
                    "POST",
                    self._path,
                    body=payload,
                    headers={"Content-Type": "application/json", "Authorization": f"Bearer {self.api_key}"},
                )
                response = conn.getresponse()
                if 200 <= response.status < 300:
                    if keep_open:
                        guard.disarm_deadline()
                    result = read(response, guard)
                    if guard.fired:
                        raise OSError("interrupted")
                    succeeded = True
                    return (result, conn, guard) if keep_open else result
                try:
                    text = response.read(65536).decode("utf-8", errors="replace")
                except (OSError, http.client.HTTPException):
                    text = ""
                message = text[:200]
                try:
                    obj = _loads(text)
                    err_obj = obj.get("error") if isinstance(obj, dict) else None
                    if isinstance(err_obj, dict) and err_obj.get("message") is not None:
                        message = str(err_obj["message"])
                except ValueError:
                    pass
                failure = LlmError("http_error", f"HTTP {response.status}: {message}", response.status)
                if not _is_retryable(failure):
                    raise failure
                backoff = _parse_retry_after(response.getheader("Retry-After")) or backoff
            except (LlmError, OSError, http.client.HTTPException) as err:
                if guard.fired == "timeout" or isinstance(err, TimeoutError):
                    failure = LlmError("timeout", f"no response within {self.timeout} s")
                elif guard.fired == "aborted" or (cancel is not None and cancel.is_set()):
                    raise LlmError("aborted", "request aborted") from None
                elif isinstance(err, LlmError):
                    if not _is_retryable(err):
                        raise
                    failure = err
                else:
                    failure = LlmError("network", f"network error: {err}")
            finally:
                if not (succeeded and keep_open):
                    guard.close()
                    conn.close()
            if attempt > self.max_retries:
                raise failure
            self.sleep(backoff)

    # -- public API

    def complete(
        self,
        messages: list[dict[str, Any]],
        *,
        tools: Mapping[str, Tool] | None = None,
        cancel: threading.Event | None = None,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> Completion:
        def read(response: http.client.HTTPResponse, guard: _Guard) -> Completion:
            raw = response.read()
            if guard.fired:
                raise OSError("interrupted")
            try:
                data = _loads(raw.decode("utf-8"))
            except ValueError:
                raise LlmError("bad_response", "response is not valid JSON") from None
            choices = data.get("choices") if isinstance(data, dict) else None
            choice = choices[0] if isinstance(choices, list) and choices else None
            message = choice.get("message") if isinstance(choice, dict) else None
            if not isinstance(message, dict):
                raise LlmError("bad_response", "response has no choices[0].message")
            calls = []
            for c in message.get("tool_calls") or []:
                fn = c.get("function") or {}
                calls.append(_make_tool_call(c.get("id") or "", fn.get("name") or "", fn.get("arguments") or ""))
            return Completion(
                content=message.get("content") or "",
                tool_calls=calls,
                finish_reason=choice.get("finish_reason"),
                usage=data.get("usage"),
            )

        payload = self._body(messages, tools, temperature, max_tokens, False)
        return self._exchange(payload, cancel, False, read)

    def stream(
        self,
        messages: list[dict[str, Any]],
        *,
        tools: Mapping[str, Tool] | None = None,
        cancel: threading.Event | None = None,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> Iterator[TextDelta | StreamDone]:
        payload = self._body(messages, tools, temperature, max_tokens, True)
        response, conn, guard = self._exchange(payload, cancel, True, lambda r, g: r)
        try:
            content = ""
            finish_reason = None
            usage = None
            done = False
            slots: dict[int, dict[str, str]] = {}

            def chunks() -> Iterator[bytes]:
                while True:
                    data = response.read1(4096)
                    if not data:
                        return
                    yield data

            try:
                for ev in parse_sse(chunks()):
                    if ev.data == "[DONE]":
                        done = True
                        break
                    try:
                        obj = _loads(ev.data)
                    except ValueError:
                        raise LlmError("bad_response", "stream event is not valid JSON") from None
                    if not isinstance(obj, dict):
                        raise LlmError("bad_response", "stream event is not a JSON object")
                    if obj.get("error"):
                        err = obj["error"]
                        msg = err.get("message") if isinstance(err, dict) else str(err)
                        raise LlmError("stream_error", msg or "stream error")
                    if obj.get("usage"):
                        usage = obj["usage"]
                    choices = obj.get("choices") or []
                    if not choices:
                        continue
                    choice = choices[0]
                    delta = choice.get("delta") or {}
                    if delta.get("content"):
                        content += delta["content"]
                        yield TextDelta(delta["content"])
                        if cancel is not None and cancel.is_set():
                            raise LlmError("aborted", "request aborted")
                    for tc in delta.get("tool_calls") or []:
                        slot = slots.setdefault(tc.get("index") or 0, {"id": "", "name": "", "args": ""})
                        fn = tc.get("function") or {}
                        if tc.get("id"):
                            slot["id"] = tc["id"]
                        if fn.get("name"):
                            slot["name"] += fn["name"]
                        if fn.get("arguments"):
                            slot["args"] += fn["arguments"]
                    if choice.get("finish_reason"):
                        finish_reason = choice["finish_reason"]
            except LlmError as err:
                if err.code != "aborted" and cancel is not None and cancel.is_set():
                    raise LlmError("aborted", "request aborted") from None
                raise
            except (OSError, http.client.HTTPException) as err:
                if cancel is not None and cancel.is_set():
                    raise LlmError("aborted", "request aborted") from None
                raise LlmError("network", f"stream failed: {err}") from None
            if cancel is not None and cancel.is_set():
                raise LlmError("aborted", "request aborted")
            if not done and finish_reason is None:
                raise LlmError("stream_truncated", "stream ended before [DONE] or a finish_reason")
            calls = [_make_tool_call(s["id"], s["name"], s["args"]) for _, s in sorted(slots.items())]
            yield StreamDone(StreamMessage(content, calls), finish_reason, usage)
        finally:
            guard.close()
            conn.close()


# ------------------------------------------------------------------ agent


def run_agent(
    client,
    messages: list[dict[str, Any]],
    tools: Mapping[str, Tool] | None = None,
    *,
    max_steps: int = 8,
    cancel: threading.Event | None = None,
    max_tool_output: int = 10_000,
) -> AgentResult:
    history = list(messages)
    for step in range(1, max_steps + 1):
        reply = client.complete(history, tools=tools, cancel=cancel)
        assistant: dict[str, Any] = {"role": "assistant", "content": reply.content}
        if reply.tool_calls:
            assistant["tool_calls"] = [
                {"id": c.id, "type": "function", "function": {"name": c.name, "arguments": c.raw_arguments}}
                for c in reply.tool_calls
            ]
        history.append(assistant)
        if not reply.tool_calls:
            return AgentResult(reply.content, history, step)

        for call in reply.tool_calls:
            tool = (tools or {}).get(call.name)
            if tool is None:
                content = json.dumps({"error": f"unknown tool: {call.name}"}, ensure_ascii=False, separators=(",", ":"))
            elif call.arguments is None:
                content = json.dumps({"error": "invalid arguments: expected a JSON object"}, separators=(",", ":"))
            else:
                try:
                    result = tool.fn(call.arguments, cancel)
                    content = result if isinstance(result, str) else json.dumps(result, ensure_ascii=False, separators=(",", ":"))
                except Exception as err:  # the model gets the message, never a traceback
                    content = json.dumps({"error": str(err)}, ensure_ascii=False, separators=(",", ":"))
            if len(content) > max_tool_output:
                content = content[:max_tool_output] + "…[truncated]"
            history.append({"role": "tool", "tool_call_id": call.id, "content": content})
    raise LlmError("max_steps", f"no final answer after {max_steps} steps")


# ------------------------------------------------------------------ context


def _default_count(message: Mapping[str, Any]) -> int:
    n = len(str(message.get("content") or ""))
    return -(-n // 4) + 4


def trim_to_budget(
    messages: list[dict[str, Any]],
    max_tokens: int,
    count_tokens: Callable[[dict[str, Any]], int] | None = None,
) -> list[dict[str, Any]]:
    count = count_tokens or _default_count
    system = [m for m in messages if m.get("role") == "system"]
    units: list[list[dict[str, Any]]] = []
    for m in messages:
        if m.get("role") == "system":
            continue
        if m.get("role") == "tool" and units:
            units[-1].append(m)
        else:
            units.append([m])
    used = sum(count(m) for m in system)
    kept: list[dict[str, Any]] = []
    for i in range(len(units) - 1, -1, -1):
        cost = sum(count(m) for m in units[i])
        if used + cost > max_tokens:
            if i == len(units) - 1:
                raise LlmError("context_too_large", "system prompt and latest message exceed the budget")
            break
        used += cost
        kept = units[i] + kept
    return system + kept


# ------------------------------------------------------------------ structured output


def _balanced_slice(text: str) -> Any:
    """Parse the first balanced {...} or [...] that is valid JSON, or return None."""
    for start, open_char in enumerate(text):
        if open_char not in "{[":
            continue
        stack: list[str] = []
        in_string = False
        i = start
        while i < len(text):
            c = text[i]
            if in_string:
                if c == "\\":
                    i += 1
                elif c == '"':
                    in_string = False
            elif c == '"':
                in_string = True
            elif c in "{[":
                stack.append("}" if c == "{" else "]")
            elif c in "}]":
                if not stack or stack.pop() != c:
                    break
                if not stack:
                    try:
                        return _loads(text[start : i + 1])
                    except ValueError:
                        break
            i += 1
    return None


_FENCE = re.compile(r"```(?:json)?\s*\n?([\s\S]*?)```", re.IGNORECASE)


def extract_json(text: str) -> Any:
    trimmed = str(text).strip()
    try:
        return _loads(trimmed)
    except ValueError:
        pass
    for m in _FENCE.finditer(trimmed):
        try:
            return _loads(m.group(1).strip())
        except ValueError:
            pass
    found = _balanced_slice(trimmed)
    if found is not None:
        return found
    raise LlmError("no_json", "no JSON found in the model output")


def generate_structured(
    client,
    messages: list[dict[str, Any]],
    validate: Callable[[Any], Valid | Invalid],
    *,
    max_repairs: int = 2,
) -> StructuredResult:
    history = list(messages)
    last_errors: list[str] = []
    for attempt in range(1, max_repairs + 2):
        reply = client.complete(history)
        try:
            result = validate(extract_json(reply.content))
            if isinstance(result, Valid):
                return StructuredResult(result.value, attempt)
            errors = list(result.errors)
        except LlmError as err:
            if err.code != "no_json":
                raise
            errors = ["the reply contained no JSON"]
        last_errors = errors
        history.append({"role": "assistant", "content": reply.content})
        history.append(
            {"role": "user", "content": f"Your previous reply was invalid: {'; '.join(errors)}. Reply with only the corrected JSON."}
        )
    raise LlmError("invalid_output", f"model output stayed invalid after {max_repairs} repairs: {'; '.join(last_errors)}")
