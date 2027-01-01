# LLM API client in Go

Specification: [../README.md](../README.md). Edit the files in `starter/`.

```bash
npm run project -- llm-client --lang go              # your code
npm run project -- llm-client --lang go --reference  # the reference solution
```

The package is `llmclient`. The tests start a scripted fake model server with `net/http/httptest` on `127.0.0.1` and run with `-race`. No network or API key is needed.

## API

Standard library only (`net/http`, `encoding/json`, `context`). The starter contains all types, constants and `NewClient`; every function below panics with `TODO` until you write it.

| Specification (JavaScript) | Go |
|---|---|
| `LlmError` with `code`, `status` | `*LlmError{Code, Message, Status}`; `Code` is a string type with constants `CodeHTTPError`, `CodeNetwork`, `CodeTimeout`, `CodeAborted`, `CodeBadResponse`, `CodeStreamError`, `CodeStreamTruncated`, `CodeMaxSteps`, `CodeNoJSON`, `CodeInvalidOutput`, `CodeContextTooLarge`. Use `errors.As` to read it. `Status` is 0 when there is none. |
| `parseSse(chunks)` | `ParseSSE(r io.Reader, yield func(Event) bool) error`. `yield` returns `false` to stop. The result is the first read error other than `io.EOF`. `Event{Event, Data string; ID *string}`; `ID` is `nil` when there was no `id` field. |
| `createLlmClient({...})` | `NewClient(Options) *Client`. `DefaultOptions(baseURL, apiKey, model)` sets `MaxRetries: 2` and `Timeout: 30s`. |
| `fetch` | `Options.HTTPClient *http.Client` (nil: `&http.Client{}`). |
| `sleep(ms)` | `Options.Sleep func(ctx, time.Duration) error`. Tests pass a recorder; nil waits on a timer that stops when `ctx` ends. |
| `maxRetries`, `timeoutMs` | `Options.MaxRetries` (0 means no retries), `Options.Timeout` (0 means 30 s). |
| `signal` (`AbortSignal`) | the `context.Context` argument. A cancelled or expired caller context gives `CodeAborted`. |
| `client.complete(messages, {tools, temperature, maxTokens})` | `(*Client).Complete(ctx, []Message, CallOptions{Tools, Temperature *float64, MaxTokens int}) (*Completion, error)`. `Temperature` is omitted when nil, `MaxTokens` when 0. |
| `client.stream(messages, options)` (async generator) | `(*Client).Stream(ctx, messages, opts, onText func(delta string)) (*Completion, error)`. `onText` (may be nil) is called for every text fragment, in order. The returned `Completion` is the `done` event: `Content`, `ToolCalls`, `FinishReason`, `Usage` (`nil` if the server sent none). When an error is returned, the fragments already delivered to `onText` stay delivered. |
| `{ content, toolCalls, finishReason, usage }` | `Completion{Content string; ToolCalls []ToolCall; FinishReason string; Usage *Usage}`. `ToolCalls` is an empty, non-nil slice when there are none. |
| `{ id, name, arguments, rawArguments }` | `ToolCall{ID, Name string; Arguments map[string]any; RawArguments string}`. `Arguments` is `nil` when the JSON is invalid or not an object; an empty raw string gives an empty map. Numbers decode to `float64`. |
| tools object `{ name: { description, parameters, fn } }` | `[]Tool{{Name, Description, Parameters json.RawMessage, Fn}}`. `Fn func(ctx context.Context, args map[string]any) (any, error)`. Empty `Parameters` is sent as `{"type":"object","properties":{}}`. |
| a tool that throws | `Fn` returns an error, or panics. Both become `{"error":"..."}` for the model; the panic must not crash the agent. |
| message objects | `Message{Role, Content string; ToolCalls []MessageToolCall; ToolCallID string}`, tagged for the wire format (`content` is always sent; `tool_calls` and `tool_call_id` are omitted when empty). |
| `runAgent({client, messages, tools, maxSteps, signal, maxToolOutput})` | `RunAgent(ctx, client Completer, messages, tools, AgentOptions{MaxSteps, MaxToolOutput}) (*AgentResult, error)`. Zero options select 8 and 10000. `Completer` is the interface with the `Complete` method; `*Client` implements it. `AgentResult{Content, Messages, Steps}`. |
| `trimToBudget(messages, maxTokens, countTokens)` | `TrimToBudget(messages, maxTokens, countTokens func(Message) int) ([]Message, error)`. `nil` selects the default estimate. |
| `extractJson(text)` | `ExtractJSON(text) (any, error)`. The value is what `json.Unmarshal` gives for `any` (`map[string]any`, `[]any`, `float64`, `string`, `bool`, `nil`). |
| `generateStructured({client, messages, validate, maxRepairs})` | `GenerateStructured(ctx, client, messages, validate func(any) Validation, maxRepairs int) (*StructuredResult, error)`. Pass `DefaultMaxRepairs` (2) for the default; `0` means no repairs. `Validation{OK, Value, Errors}`; `StructuredResult{Value, Attempts}`. |

## Notes

- **Cancellation and timeouts.** Derive one context per attempt with `context.WithCancel(ctx)` and a `time.AfterFunc` that sets a flag and cancels it. When `http.Client.Do` or a body read fails, check the caller's `ctx.Err()` first (`CodeAborted`), then your flag (`CodeTimeout`), else `CodeNetwork`. A cancelled context must never be retried, and a context that is already done must not send a request.
- **Streaming timeout.** For `Stream`, stop the timer when the response headers arrive, and keep the attempt's context alive until you are done reading the body. Cancelling it early cuts the body off.
- **Where retries stop.** Retries cover failures before the first body byte of a stream. Once `Stream` is reading events, errors are final: `CodeStreamError` for an `error` payload, `CodeBadResponse` for a payload that is not JSON, `CodeNetwork` when the connection breaks (the body reader returns `io.ErrUnexpectedEOF`), `CodeStreamTruncated` when the body ends cleanly without `[DONE]` or a `finish_reason`.
- **SSE over bytes.** `\r`, `\n` and `\r\n` never occur inside a multibyte UTF-8 sequence, so split lines on bytes and convert a complete line to a string. Every `Read` can end in the middle of a character, a `\r\n` or a BOM. Keep a byte buffer between reads. Read into a fixed buffer and do not assume one `Read` is one network chunk.
- **Tool arguments.** The model writes `arguments` as a string. Decode into `any` and accept only `map[string]any`.
- **Tool output.** Strings are used as they are. Other values go through `json.Encoder` with `SetEscapeHTML(false)` (the default escapes `<`, `>` and `&`) with the trailing newline removed. The truncation limit counts characters (runes), not bytes.
- **No mutation.** `append` onto a caller's slice can write into its spare capacity. Copy `messages` before you add to it.
- **Token estimate.** `ceil(runes/4) + 4` per message, counting characters.
- **Not applicable from the JavaScript text.** `TextDecoder`, `AbortController` and `fetch` streams: use `io.Reader`, `context` and `http.Response.Body`. The `__proto__` and `constructor` tool-name case is covered by a name lookup in a `map[string]Tool`, which has no inherited properties.
