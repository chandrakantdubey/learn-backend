*Figure: a histogram counts samples in exponential buckets, so memory stays fixed and each reported percentile is within one bucket of the true value. Histograms from several servers add up, percentiles do not.*

```mermaid
flowchart LR
    S["latency samples (ms)"] --> H["bucket i holds values up to base^i<br>base 1.1: at most 10% error"]
    H --> P["p99: walk buckets until the count<br>reaches ceil(0.99 x total)"]
    H1["server 1 histogram"] --> M["merge: add bucket counts"]
    H2["server 2 histogram"] --> M
    M --> P2["p99 of the whole fleet"]
    X["average of two p99 values"] -. "wrong answer" .-> P2
```
