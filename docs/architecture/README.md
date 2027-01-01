# Architecture write-ups

Worked system designs. Each follows the same structure so you can compare them, and each links to the lessons and projects where you can build the underlying parts.

## Method

1. **Clarify requirements.** Functional (what it does) and non-functional (latency, availability, durability, consistency). Write down what is out of scope.
2. **Estimate.** Requests per second, storage, bandwidth ([back-of-envelope estimation](back-of-envelope-estimation.md)).
3. **Define the API.** Endpoints or messages, with idempotency and pagination.
4. **Design the data model.** Access patterns first, then schema and keys.
5. **Draw the high-level flow.** Then deepen the one or two parts that are hard.
6. **Scale and partition.** Identify the first bottleneck and what you do about it.
7. **Failure modes.** What breaks, how you notice, what users see.
8. **Trade-offs.** State what you chose, what you gave up, and what would change your mind.

Use the [design doc](../templates/design-doc.md) and [ADR](../templates/adr.md) templates for real work.

*Figure: the method is a loop: clarify, estimate, sketch the API and data, draw the flow, then deepen the hard part and its failure modes until the trade-offs are explicit.*

```mermaid
flowchart LR
    R["requirements<br>and non-goals"] --> E["estimates<br>rps, storage, bandwidth"]
    E --> API["API and<br>data model"]
    API --> F["high-level flow"]
    F --> D["deepen the hard part"]
    D --> FM["failure modes"]
    FM --> T["trade-offs"]
    T -. "new constraint found" .-> R
```

## Designs

| Design | Core ideas |
|---|---|
| [URL shortener](url-shortener.md) | id generation, read-heavy caching, redirects |
| [Rate limiter service](rate-limiter-service.md) | token bucket, shared counters, failure policy |
| [Notification system](notification-system.md) | queues, fan-out, retries, preferences, dedup |
| [Chat system](chat-system.md) | websockets, ordering, presence, offline delivery |
| [News feed](news-feed.md) | fan-out on write vs read, ranking, hot accounts |
| [Payments ledger](payments-ledger.md) | double entry, idempotency, reconciliation |
| [File storage and sync](file-storage-sync.md) | chunking, dedup, metadata vs blobs, conflicts |
| [Search autocomplete](search-autocomplete.md) | tries, top-k, offline aggregation, caching |
| [Job scheduler](job-scheduler.md) | leases, at-least-once, time wheels, partitioning |
| [API gateway](api-gateway.md) | routing, auth, limits, resilience at the edge |
| [RAG system](rag-system.md) | chunking, embeddings, ACL-filtered retrieval, evals |
| [LLM gateway](llm-gateway.md) | quotas in tokens, routing, fallback, usage and cost |

Background: [back-of-envelope estimation](back-of-envelope-estimation.md), [distributed systems guide](../../guides/distributed-systems.md), [scalability and caching guide](../../guides/scalability-and-caching.md).
