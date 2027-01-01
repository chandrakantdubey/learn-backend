*Figure: a token bucket refills continuously up to its capacity. Each request spends tokens, a full bucket allows a burst, and an empty bucket rejects with 429 and a `Retry-After`.*

```mermaid
flowchart LR
    R["Refill: rate tokens per second<br>up to capacity"] --> B[("Bucket<br>tokens = min(capacity, tokens + elapsed x rate)")]
    Q["Request costing n tokens"] --> D{"tokens >= n?"}
    B --> D
    D -- "yes" --> OK["Allow<br>tokens -= n"]
    D -- "no" --> NO["429 Too Many Requests<br>Retry-After = (n - tokens) / rate"]
```
