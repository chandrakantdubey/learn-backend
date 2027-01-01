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

## Your task

`validateToolCall(call, tools)` where `call` is `{ name, arguments }` (`arguments` is an object or a JSON string, as providers return it) and `tools[name].params` maps argument names to rules `{ type: 'string' | 'number' | 'integer' | 'boolean', required?, enum?, min?, max? }`. Return `{ ok: true, args }` or `{ ok: false, errors }`, where `errors` maps a key to a code:

- `errors.tool = 'unknown_tool'` when the name is not in `tools`.
- `errors.arguments = 'invalid_json'` when a string does not parse to a plain object (arrays and `null` are invalid too).
- Per argument: `'required'`, `'type'` (`integer` rejects `1.5`, `number` rejects `NaN` and numeric strings), `'enum'`, `'min'`, `'max'` (the first failing check only), and `'unknown_argument'` for names not declared in `params`.

`runAgent({ model, tools, input, maxSteps = 5 })` is async:

- `messages` starts as `[{ role: 'user', content: input }]`. Each step calls `await model(copyOfMessages)`, which returns `{ type: 'final', content }` or `{ type: 'tool_call', name, arguments }`.
- On `final`, return `{ status: 'done', output: content, messages, steps }`, where `steps` is the number of model calls made.
- On `tool_call`, append `{ role: 'assistant', toolCall: { name, arguments } }`. If validation fails, append `{ role: 'tool', name, error: errors }` and do **not** call the handler, so the model can correct itself. Otherwise call `await tools[name].handler(args)` and append `{ role: 'tool', name, result }`. If the handler throws, append `{ role: 'tool', name, error: { handler: 'failed' } }` (never leak the exception message to the model) and continue.
- Any other reply type returns `{ status: 'error', reason: 'bad_model_reply', messages, steps }`.
- After `maxSteps` model calls without a final answer, return `{ status: 'max_steps', messages, steps: maxSteps }`.

## Run

```bash
npm run check -- 13.03
```

Background: [AI backends guide](../../../../guides/ai-backends.md), [LLM client project](../../../../projects/llm-client/README.md).
