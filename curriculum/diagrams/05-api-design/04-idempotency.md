*Figure: the first request with a key runs the operation and stores the result. A retry with the same key and body replays the stored result. The same key with a different body is a conflict.*

```mermaid
flowchart TD
    A["POST with Idempotency-Key K<br>and body fingerprint F"] --> B{"Result stored<br>for K?"}
    B -- "no" --> C["Lock K, run the operation"]
    C --> D{"Succeeded?"}
    D -- "yes" --> E["Store K, F, result<br>return result"]
    D -- "no" --> F2["Store nothing<br>K can be retried"]
    B -- "yes" --> G{"Stored fingerprint<br>equals F?"}
    G -- "yes" --> H["Replay stored result<br>operation does not run again"]
    G -- "no" --> I["409 conflict:<br>key reused for another request"]
```
