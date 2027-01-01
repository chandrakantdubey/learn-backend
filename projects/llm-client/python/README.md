# LLM API client in Python

Specification: [../README.md](../README.md). Edit `starter/llm_client.py`.

```bash
npm run project -- llm-client --lang python               # run the suite against your code
npm run project -- llm-client --lang python --reference   # run it against the reference
```

The suite starts a scripted fake model server on `127.0.0.1` (a `ThreadingHTTPServer` inside the test file), so no network or API key is needed. Standard library only: use `http.client`, `json`, `threading`, `codecs`.

## API

Everything lives in `llm_client.py`. The starter gives you the error type and all data classes; you implement the functions and methods that raise `NotImplementedError`.

| JavaScript | Python |
|---|---|
| `LlmError` with `code`, `status` | `LlmError(code, message="", status=None)`, attributes `.code`, `.status` |
| `parseSse(chunks)` | `parse_sse(chunks)`: generator of `SseEvent(event, data, id)`; `id` is `None` when absent |
| `createLlmClient({...})` | `LlmClient(base_url, api_key, model, *, sleep=time.sleep, max_retries=2, timeout=30.0)` |
| `client.complete(messages, options)` | `client.complete(messages, *, tools=None, cancel=None, temperature=None, max_tokens=None)` returns `Completion(content, tool_calls, finish_reason, usage)` |
| `client.stream(messages, options)` | `client.stream(...)`: generator of `TextDelta(delta)` and a final `StreamDone(message, finish_reason, usage)`; `message` is `StreamMessage(content, tool_calls)`; `usage` is `None` unless the server sent it |
| tool call `{id, name, arguments, rawArguments}` | `ToolCall(id, name, arguments, raw_arguments)`; `arguments` is a `dict` or `None` |
| tool `{ description, parameters, fn }` | `Tool(description, fn, parameters=None)`; tools are a `dict[str, Tool]` |
| `runAgent({...})` | `run_agent(client, messages, tools=None, *, max_steps=8, cancel=None, max_tool_output=10_000)` returns `AgentResult(content, messages, steps)` |
| `trimToBudget(messages, max, count)` | `trim_to_budget(messages, max_tokens, count_tokens=None)` |
| `extractJson(text)` | `extract_json(text)` |
| `generateStructured({...})` | `generate_structured(client, messages, validate, *, max_repairs=2)` returns `StructuredResult(value, attempts)` |
| validator result `{ ok: true, value }` / `{ ok: false, errors }` | `Valid(value)` / `Invalid(errors)` |

Messages are plain `dict`s (`{"role": "user", "content": "Hi"}`), exactly as sent on the wire.

### Differences from the JavaScript version

- **Cancellation.** There is no `AbortSignal`. Pass a `threading.Event` as `cancel`. When it is set, the current request stops with `LlmError("aborted")` and is never retried. An event that is already set sends no request. `run_agent` passes the same event to every tool.
- **Time in seconds.** `timeout` and the values passed to `sleep` are seconds (floats), not milliseconds. Backoff is `0.5 * 2 ** (attempt - 1)`, so the sleeps are `0.5, 1.0, 2.0, ...`; `Retry-After: 2` sleeps `2.0`; the cap is `60.0`.
- **No `fetch` option.** The client talks HTTP itself with `http.client`. Tests point `base_url` at the fake server.
- **Tool functions** are synchronous and are called as `fn(arguments, cancel)`, where `arguments` is a `dict` and `cancel` is the event given to `run_agent` (or `None`). They return a `str` (used as is) or any JSON-serializable value (`json.dumps` with compact separators). Any `Exception` they raise becomes `{"error": "<message>"}` for the model.
- **Tool lookup** is a plain dict lookup, so names such as `constructor` or `__class__` are simply unknown tools.
- **Truncation** counts Python characters (code points). The marker is `…[truncated]` (one `…`).
- **Streaming** uses blocking reads on a single thread. `parse_sse` takes any iterable of `bytes`, `bytearray` or `str`. Use `codecs.getincrementaldecoder("utf-8")` so a character split between chunks survives. A leading BOM is dropped.

### How to interrupt a blocking read

`http.client` reads block, and a deadline or cancel event must still end them. The reference starts a small watcher thread per attempt. It polls the deadline and the event every 5 ms and calls `socket.shutdown(SHUT_RDWR)` on the connection's socket when either fires; the pending read then fails at once. The error is classified by what fired: deadline means `timeout` (retryable), event means `aborted`, anything else means `network`. Close the watcher and the connection in a `finally` block, including when a generator is closed early. For `stream`, the deadline covers only connecting and the response headers; the cancel event stays active for the whole stream.

Tips:

- Read a streamed body with `response.read1(4096)` in a loop, and feed the chunks to `parse_sse`. A connection cut in the middle of a chunked body raises `http.client.IncompleteRead`; report it as `network`. A body that ends cleanly without `[DONE]` or a `finish_reason` is `stream_truncated`.
- Build the request body with `json.dumps(..., ensure_ascii=False).encode("utf-8")`.
- Use `urllib.parse.urlsplit(base_url)` to split host, port and path prefix. Strip a trailing `/` from the path.
- `email.utils.parsedate_to_datetime` parses an HTTP-date `Retry-After`.
- Python's `json.loads` accepts `NaN` and `Infinity`; pass `parse_constant` to reject them like `JSON.parse` does.
