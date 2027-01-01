# LLM API client: streaming, tools and reliability

Integrate a large language model the way production services do, without an SDK. You parse a **Server-Sent Events** byte stream, assemble streamed **tool calls** from fragments, run an **agent loop** that lets the model call your functions, and make the whole thing survive rate limits, timeouts, malformed output and context limits.

The wire format is the widely implemented OpenAI-compatible chat completions API (`POST /v1/chat/completions`), which many hosted and local servers (vLLM, Ollama, llama.cpp, LiteLLM and others) also speak. The tests run against a scripted fake server, so no API key or network is needed.

## Background

### Request and response

```http
POST /v1/chat/completions
Authorization: Bearer sk-...
Content-Type: application/json

{ "model": "m", "messages": [{ "role": "user", "content": "Hi" }], "stream": false,
  "tools": [{ "type": "function", "function": { "name": "add", "description": "Add numbers", "parameters": { "type": "object", "properties": { "a": { "type": "number" } } } } }] }
```

```json
{ "choices": [{ "message": { "role": "assistant", "content": null,
    "tool_calls": [{ "id": "call_1", "type": "function", "function": { "name": "add", "arguments": "{\"a\":1,\"b\":2}" } }] },
  "finish_reason": "tool_calls" }],
  "usage": { "prompt_tokens": 20, "completion_tokens": 9, "total_tokens": 29 } }
```

Note that `arguments` is a **string of JSON written by the model**. It can be invalid; never assume it parses. After running the tool you append the assistant message (with its `tool_calls`) and then one `{ "role": "tool", "tool_call_id": "call_1", "content": "..." }` message per call, and ask again.

### Streaming (SSE)

With `"stream": true` the response is `text/event-stream`. The body is a byte stream of UTF-8 text:

```text
data: {"choices":[{"delta":{"role":"assistant","content":"Hel"}}]}

data: {"choices":[{"delta":{"content":"lo"}}]}

data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"add","arguments":"{\"a\""}}]}}]}

data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":":1}"}}]},"finish_reason":"tool_calls"}]}

data: [DONE]

```

SSE rules (WHATWG HTML spec, "Server-sent events"):

- Lines end with `\n`, `\r\n` or `\r`. A blank line ends an event.
- `field: value` lines; one optional space after the colon is removed. Lines starting with `:` are comments (keep-alives). Unknown fields are ignored.
- Several `data:` lines in one event are joined with `\n`.
- An event is only dispatched when its blank line arrives; a partial event at the end of the stream is discarded.
- A UTF-8 character may be split across two network chunks; decode with a streaming `TextDecoder`.
- Tool calls are streamed as fragments identified by `index`: the `id` and `name` arrive first, `arguments` arrives in pieces you concatenate.

*Figure: a streamed response is a series of server-sent events. The parser joins chunks that split an event, yields each `data:` payload, and stops at `[DONE]`.*

```mermaid
sequenceDiagram
    participant C as Client
    participant P as SSE parser
    participant A as Model API
    C->>A: POST /chat, stream: true
    A-->>P: data: {"delta":"Hel
    Note over P: incomplete line: buffer it
    A-->>P: lo"}, blank line, data: {"delta":" world"}, blank line
    P-->>C: delta "Hello"
    P-->>C: delta " world"
    A-->>P: data: [DONE]
    P-->>C: end of stream
```

### Reliability

- **429 / 5xx** are transient: retry with exponential backoff, and honor `Retry-After`. **4xx** other than 429 are your bug: fail fast with the server's message.
- Every call needs a **timeout**; the caller needs an `AbortSignal` to cancel.
- Models drift from the format you asked for. Validate structured output and ask the model to repair it, a bounded number of times.
- Context windows are finite: trim old messages but never separate a tool call from its results.

*Figure: the agent loop sends the conversation, runs the tool the model asks for, appends the result, and asks again until the model answers or the step limit is reached.*

```mermaid
flowchart TD
    S["messages"] --> CALL["chat request"]
    CALL --> R{"response has<br>tool calls?"}
    R -- "no" --> OUT["final answer"]
    R -- "yes" --> RUN["run each tool<br>append results as tool messages"]
    RUN --> LIM{"under max steps?"}
    LIM -- "yes" --> CALL
    LIM -- "no" --> STOP["stop: step limit"]
```

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- llm-client`).

1. `LlmError` (provided) with `code` (`'http_error' | 'network' | 'timeout' | 'aborted' | 'bad_response' | 'stream_error' | 'stream_truncated' | 'max_steps' | 'no_json' | 'invalid_output' | 'context_too_large'`), optional `status`.
2. `parseSse(chunks)`: async generator. `chunks` is an async (or sync) iterable of `Buffer`/`Uint8Array`/string. Yields `{ event, data, id }` (`event` defaults to `'message'`, `id` to `undefined`). Follow the rules above. A leading UTF-8 BOM is ignored. An event with an empty `data:` line yields `data: ''`; an event with no `data` field at all is not dispatched.
3. `createLlmClient({ baseUrl, apiKey, model, fetch = globalThis.fetch, sleep, maxRetries = 2, timeoutMs = 30000 })` returns `{ complete, stream }`:
   - `complete(messages, { tools, signal, temperature, maxTokens })` returns `{ content, toolCalls, finishReason, usage }`. `toolCalls` is `[{ id, name, arguments, rawArguments }]` where `arguments` is the parsed object or `null` when the JSON is invalid (`rawArguments` keeps the string). `tools` is an object `{ name: { description, parameters, fn } }`; send it as the API's `tools` array (without `fn`). Send `Authorization: Bearer <apiKey>`, JSON body with `model`, `messages`, `stream: false`, plus `temperature` / `max_tokens` only when given.
   - Retries (up to `maxRetries` extra attempts): status 429, 500, 502, 503, 504 and network errors and timeouts. Wait `Retry-After` seconds when the header is present (cap at 60 s), else `500 * 2^(attempt-1)` ms (500, 1000, ...). Use `sleep(ms)`. Other 4xx: throw `LlmError('http_error')` immediately, with `status` and the message from `{ error: { message } }` when present. After the last retry throw the last error.
   - `timeoutMs` bounds one attempt including reading the body: on expiry throw `LlmError('timeout')` (retryable). If the caller's `signal` aborts, throw `LlmError('aborted')` and never retry. A body that is not valid JSON or lacks `choices[0]` is `LlmError('bad_response')`.
   - `stream(messages, options)` is an async generator that sends `stream: true`, with the same retry rules for failures **before** the first byte of the body. It yields `{ type: 'text', delta }` for each content fragment and finally `{ type: 'done', message: { content, toolCalls }, finishReason, usage }` (usage only if the server sent it). It stops at `data: [DONE]`. A JSON payload with an `error` field mid-stream throws `LlmError('stream_error')`. A stream that ends with neither `[DONE]` nor a `finish_reason` throws `LlmError('stream_truncated')`. Aborting the signal ends the generator with `LlmError('aborted')`.
4. `runAgent({ client, messages, tools, maxSteps = 8, signal, maxToolOutput = 10000 })` runs the tool loop. Each step calls `client.complete(messages, { tools, signal })`, appends the assistant message (`{ role: 'assistant', content, tool_calls: [{ id, type: 'function', function: { name, arguments: rawArguments } }] }`, omitting `tool_calls` when there are none). With no tool calls it returns `{ content, messages, steps }`. Otherwise run each call in order and append `{ role: 'tool', tool_call_id, content }`:
   - unknown tool, invalid JSON arguments, or a tool that throws: `content` is `JSON.stringify({ error: message })` (never a stack trace), and the loop continues so the model can recover;
   - success: strings are used as-is, other values `JSON.stringify`'d; output longer than `maxToolOutput` characters is cut and ends with `…[truncated]`.
   After `maxSteps` model calls without a final answer throw `LlmError('max_steps')`. The caller's `messages` array must not be mutated.
5. `trimToBudget(messages, maxTokens, countTokens)` returns a new array: all `system` messages, plus the most recent messages that fit. Default token estimate: `Math.ceil(content.length / 4) + 4` per message. An assistant message with `tool_calls` and the `tool` messages answering it form one unit: keep or drop them together. The last message is always kept; if the system messages plus the last unit exceed the budget throw `LlmError('context_too_large')`.
6. `extractJson(text)` returns the parsed JSON found in model output: the whole text, else the first ```` ```json ```` (or plain ```` ``` ````) fenced block, else the first balanced `{...}` or `[...]` found by scanning (aware of strings and escapes). Throw `LlmError('no_json')` otherwise.
7. `generateStructured({ client, messages, validate, maxRepairs = 2 })`: call `complete`, `extractJson`, then `validate(value)` which returns `{ ok: true, value }` or `{ ok: false, errors: [string] }`. On invalid output append the assistant reply and a user message `Your previous reply was invalid: <errors joined with "; ">. Reply with only the corrected JSON.` and try again, up to `maxRepairs` repairs. Return `{ value, attempts }`; after the last failure throw `LlmError('invalid_output')`. Text with no JSON counts as invalid output and is repaired the same way.

## Tips

- `parseSse` in one pass: decode chunks with `new TextDecoder('utf-8', { stream: true })`, append to a string buffer, and repeatedly cut complete lines (watch for a `\r` at the end of a chunk that might be the first half of `\r\n`).
- `fetch` returns `response.body`, a web `ReadableStream`; it is async iterable in Node, and yields `Uint8Array`s.
- Combine the caller's signal with your timeout through your own `AbortController` so you can tell which one fired.
- Keep the agent loop boring: it is a `for` loop over steps with a `try/catch` around each tool call.

## Stretch goals

Parallel tool execution, per-tool timeouts, streaming agent events, a token-accurate counter, prompt caching, an embeddings client with batching, a tiny vector search using the search-engine project, support for the Anthropic or Gemini wire formats behind the same interface.
