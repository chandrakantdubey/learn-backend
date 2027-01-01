"""LLM API client: SSE parsing, streaming, tool calls, agent loop and reliability (starter)."""

from __future__ import annotations

import threading
import time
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


def parse_sse(chunks: Iterable[bytes | str]) -> Iterator[SseEvent]:
    """Parse a Server-Sent Events stream. Yields one SseEvent per dispatched event."""
    raise NotImplementedError("TODO: parse_sse")


# ------------------------------------------------------------------ client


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
        self.base_url = base_url
        self.api_key = api_key
        self.model = model
        self.sleep = sleep
        self.max_retries = max_retries
        self.timeout = timeout

    def complete(
        self,
        messages: list[dict[str, Any]],
        *,
        tools: Mapping[str, Tool] | None = None,
        cancel: threading.Event | None = None,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> Completion:
        raise NotImplementedError("TODO: LlmClient.complete")

    def stream(
        self,
        messages: list[dict[str, Any]],
        *,
        tools: Mapping[str, Tool] | None = None,
        cancel: threading.Event | None = None,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> Iterator[TextDelta | StreamDone]:
        raise NotImplementedError("TODO: LlmClient.stream")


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
    raise NotImplementedError("TODO: run_agent")


# ------------------------------------------------------------------ context


def trim_to_budget(
    messages: list[dict[str, Any]],
    max_tokens: int,
    count_tokens: Callable[[dict[str, Any]], int] | None = None,
) -> list[dict[str, Any]]:
    raise NotImplementedError("TODO: trim_to_budget")


# ------------------------------------------------------------------ structured output


def extract_json(text: str) -> Any:
    raise NotImplementedError("TODO: extract_json")


def generate_structured(
    client,
    messages: list[dict[str, Any]],
    validate: Callable[[Any], Valid | Invalid],
    *,
    max_repairs: int = 2,
) -> StructuredResult:
    raise NotImplementedError("TODO: generate_structured")
