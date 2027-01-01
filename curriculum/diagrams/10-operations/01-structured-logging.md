*Figure: a log call becomes one JSON line. Base fields from the request context are merged with the event's fields, secrets are redacted by key name, and reserved fields cannot be overwritten.*

```mermaid
flowchart LR
    A["log.info('login', user, password, headers)"] --> B{"level >= logger level?"}
    B -- "no" --> D["dropped"]
    B -- "yes" --> C["merge base fields<br>(service, request_id)"]
    C --> R["redact: password, token,<br>authorization, cookie ... -> [REDACTED]<br>Bearer xyz -> Bearer [REDACTED]"]
    R --> F["set ts, level, msg last"]
    F --> J["one JSON line to stdout"]
```
