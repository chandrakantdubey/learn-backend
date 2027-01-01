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
