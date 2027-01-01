*Figure: a safe body reader checks cheap things first and never reads more than the limit, so a huge or hostile body is rejected before it can use memory.*

```mermaid
flowchart TD
    A["Request arrives"] --> B{"Content-Type is<br>application/json?"}
    B -- "no" --> E415["415 unsupported_media_type"]
    B -- "yes" --> C{"Content-Length<br>above the limit?"}
    C -- "yes" --> E413a["413 payload_too_large<br>(body never read)"]
    C -- "no" --> D["Read at most limit + 1 bytes"]
    D --> F{"More than<br>limit bytes?"}
    F -- "yes" --> E413b["413 payload_too_large"]
    F -- "no" --> G{"Empty?"}
    G -- "yes" --> E400a["400 empty_body"]
    G -- "no" --> H{"Valid JSON?"}
    H -- "no" --> E400b["400 invalid_json"]
    H -- "yes" --> OK["Parsed value"]
```
