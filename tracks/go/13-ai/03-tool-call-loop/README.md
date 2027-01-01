# Tool calls and the agent loop

An LLM agent is a loop. The model reads the conversation and either answers or asks to call a tool (`search_orders`, `send_email`). Your code runs the tool and appends the result, and the model continues. **The model's output is untrusted input.** It can name a tool that does not exist, send arguments of the wrong type, or be steered by text it read from a web page (prompt injection). So the loop must validate every call against a schema, run only registered tools, limit the number of steps, and treat tool results as data, never as instructions.

<!-- diagram:13-ai/03-tool-call-loop -->
*Figure: the model's tool call is untrusted input. It is validated before anything runs, errors go back to the model as data, and the loop stops after `max_steps` model calls.*

```mermaid
flowchart TD
    S["messages = [user input]"] --> M["call model with a copy"]
    M --> R{"reply type"}
    R -- "final" --> DONE["done: return output"]
    R -- "other" --> ERR["error: bad_model_reply"]
    R -- "tool_call" --> V{"known tool, arguments<br>match the schema?"}
    V -- "no" --> FE["append error for the model<br>handler not called"]
    V -- "yes" --> H["run handler with validated args"]
    H --> HR{"handler raised?"}
    HR -- "yes" --> HE["append handler: failed<br>(no exception text)"]
    HR -- "no" --> OK["append result"]
    FE --> L{"steps < max_steps?"}
    HE --> L
    OK --> L
    L -- "yes" --> M
    L -- "no" --> MAX["stop: max_steps"]
```
<!-- /diagram:13-ai/03-tool-call-loop -->

## Types (given)

```go
type Param struct {
	Type     string // "string", "number", "integer", "boolean"
	Required bool
	Enum     []any
	Min, Max *float64
}
type Tool struct {
	Params  map[string]Param
	Handler func(args map[string]any) (any, error)
}
type Message struct {
	Role, Content, Name string
	ToolCall            *ToolCall
	Result              any
	Error               map[string]string
}
type ToolCall struct {
	Name      string
	Arguments any
}
type Reply struct {
	Type, Content, Name string
	Arguments           any
}
type Result struct {
	Status, Output, Reason string
	Messages               []Message
	Steps                  int
}
```

## Your task

`ValidateToolCall(name string, arguments any, tools map[string]Tool) (map[string]any, map[string]string)` returns the arguments and `nil`, or `nil` and an error map. `arguments` is a `map[string]any` or a JSON `string`.

- `errors["tool"] = "unknown_tool"` when `name` is not in `tools`.
- `errors["arguments"] = "invalid_json"` when a string does not parse to a JSON object, or the value is not a map or string (a JSON array or `null` is invalid too).
- Per argument: `"required"`, `"type"` (`integer` accepts `int` and whole-number `float64`, rejects `1.5`; `number` accepts any `int` or finite `float64`; strings never count as numbers), `"enum"`, `"min"`, `"max"` (only the first failing check), and `"unknown_argument"` for names not in `Params`.

`RunAgent(model func([]Message) Reply, tools map[string]Tool, input string, maxSteps int) Result` (use `5` when `maxSteps <= 0`):

- `Messages` starts as `[{Role: "user", Content: input}]`. Each step calls `model` with a **copy** of the messages. A reply is `{Type: "final", Content}` or `{Type: "tool_call", Name, Arguments}`.
- On `final`, return `Result{Status: "done", Output: content, Messages, Steps: n}` where `n` is the number of model calls made.
- On `tool_call`, append `{Role: "assistant", ToolCall: &ToolCall{name, arguments}}`. If validation fails, append `{Role: "tool", Name: name, Error: errs}` and do **not** call the handler. Otherwise call the handler and append `{Role: "tool", Name: name, Result: result}`. If the handler returns an error, append `{Role: "tool", Name: name, Error: {"handler": "failed"}}`: never leak the error text to the model.
- Any other reply type returns `Result{Status: "error", Reason: "bad_model_reply", ...}`.
- After `maxSteps` model calls without a final answer return `Status: "max_steps"` with `Steps: maxSteps`.

## Run

```bash
npm run go -- check 13.03
```

Background: [JavaScript version](../../../node/13-ai/03-tool-call-loop/README.md), [AI backends guide](../../../../guides/ai-backends.md), [LLM client project](../../../../projects/llm-client/README.md).
