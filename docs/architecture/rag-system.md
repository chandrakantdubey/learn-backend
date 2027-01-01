# RAG system (question answering over private documents)

## Requirements

- Employees ask questions in natural language and get an answer grounded in company documents, with citations.
- Users see only documents they may read. New and changed documents become searchable within minutes.
- Answers start streaming within 2 seconds. Cost per question stays predictable.
- Non-goals: training a model, editing documents.

## Estimates

100,000 documents averaging 5,000 words give 500 million words, about 1.5 million chunks of 300 words. A 1,024-dimension float32 embedding is 4 KB, so vectors take about 6 GB plus text and metadata. That fits in one `pgvector` database or one node of a vector store, with replicas for availability. At 20 questions per second at peak, each with one embedding call, one search and one generation call of about 3,000 prompt tokens, generation dominates cost and latency.

## Flow

**Ingestion** (asynchronous, [queue](../../guides/async-work-and-messaging.md)):

1. A connector detects a new or changed document and emits an event (outbox, [lesson 09.05](../../tracks/node/09-reliability/05-outbox-and-inbox/README.md)).
2. A worker extracts text, splits it into chunks with overlap ([lesson 13.02](../../tracks/node/13-ai/02-text-chunking/README.md)), embeds the chunks in batches, and upserts rows with `doc_id`, `chunk_index`, `acl` (who may read), `version` and the text.
3. Old versions of the document's chunks are deleted after the new ones are in. Embedding calls are idempotent per `(doc_id, version, chunk_index)`.

**Query**:

1. Authenticate the user and resolve their groups.
2. Embed the question. Run vector search with an ACL filter applied **inside** the query ([lesson 13.01](../../tracks/node/13-ai/01-vector-search/README.md)), plus keyword search. Merge with reciprocal rank fusion and rerank the top 30 down to about 6.
3. Build the prompt: instructions, retrieved chunks in delimited blocks with ids, the question. Ask for an answer using only the sources and for citation ids.
4. Stream the answer. Resolve citation ids to document links. Log the trace.

*Figure: ingestion runs asynchronously from document changes to versioned chunk rows. Queries embed the question, search with the ACL filter inside the database query, rerank and generate.*

```mermaid
flowchart LR
    subgraph Ingestion
        direction TB
        SRC["document changed"] --> OB["outbox event"] --> W["worker: extract,<br>chunk, embed"] --> UP["upsert chunks<br>doc_id, version, acl"]
    end
    subgraph Query
        direction TB
        Q["question + user groups"] --> E["embed"] --> S["vector + keyword search<br>WHERE acl && user_groups"] --> RR["rerank to 6"] --> GEN["generate with citations"]
    end
    UP --> DB[("chunks + vectors")]
    DB --> S
```

## Data model

`chunks(id, doc_id, chunk_index, version, text, embedding vector(1024), acl text[], tenant_id)` with an HNSW index on `embedding` and a GIN index on `acl`. `documents(id, source_url, title, version, updated_at, status)`. `queries(id, user_id, prompt_version, model, latency_ms, tokens_in, tokens_out, cost, retrieved_chunk_ids, feedback)`.

## Scaling

- Embedding throughput is bounded by the provider's rate limit. Queue ingestion and prioritize fresh edits over backfills.
- Approximate nearest-neighbor indexes trade recall for speed. Measure recall against exact search ([lesson 13.01](../../tracks/node/13-ai/01-vector-search/README.md)) when you tune parameters.
- Cache embeddings of repeated questions and, carefully, full answers for identical question and ACL pairs.
- Partition by tenant if tenants are large or isolation is contractual.

## Failure modes

| Failure | Effect | Mitigation |
|---|---|---|
| Embedding provider down | no new documents, no query embedding | queue and retry, keyword-only fallback for queries |
| Generation provider down or slow | no answers | fallback model behind a circuit breaker, show sources only |
| Stale chunks after an update | wrong or outdated answers | versioned upserts, delete old versions, show document date |
| ACL filter bug | data leak | filter in the database query, tests with two tenants and two groups, audit log |
| Prompt injection inside a document | model follows attacker text | delimit sources, no side-effecting tools, output checks |
| Nothing relevant retrieved | confident wrong answer | similarity threshold, "I could not find this" response |

*Figure: when nothing relevant is retrieved, the system says so instead of letting the model guess. A similarity threshold decides.*

```mermaid
flowchart TD
    Q["question"] --> S["search top 30"]
    S --> T{"best score above<br>the threshold?"}
    T -- "no" --> NF["I could not find this<br>in your documents"]
    T -- "yes" --> RR["rerank, generate,<br>cite sources"]
    GEN_DOWN["generation provider down"] -. "breaker open" .-> SRC["show the sources only"]
```

## Evaluation

Build a set of real questions with the document ids that answer them. Track retrieval recall at 6, answer correctness (rubric or model-graded, calibrated on human labels), citation accuracy and refusal on unanswerable questions ([lesson 13.04](../../tracks/node/13-ai/04-eval-harness/README.md)). Run it on every change to chunking, embeddings, retrieval or prompts.

## Trade-offs

Small chunks retrieve precisely but lose context, so expand to the neighbors of a hit. A reranker adds latency and cost but often improves answer quality more than a bigger model. Hybrid search handles exact terms (error codes, names) that embeddings blur. Strict ACL filtering before ranking is slower than filtering after, but filtering after can leak and can return too few results.
