# AI backends

A language model is a slow, costly, non-deterministic remote dependency whose output is untrusted. This module builds the code around it that you can test without calling a model: vector search with metadata filters, chunking documents for retrieval, a validated tool-call loop with a step limit, and an evaluation harness that gates releases.

## Ideas that hold in every language

- Retrieval filters (tenant, permissions) are applied before ranking, and enforced on the server, never by the prompt.
- Chunks overlap so a fact cut at a boundary still appears whole somewhere.
- Tool calls from a model are validated against a schema, run with the user's privileges, limited in number, and their errors never leak internals.
- Evals are ordinary tests: fixed cases, deterministic scorers, comparison with a baseline, and a gate on regressions.

*Figure: a RAG request with tools: retrieval filtered by tenant, a prompt built from the chunks, a validated tool loop, and evals that guard every change.*

```mermaid
flowchart LR
    U["user question"] --> RET["vector + keyword search<br>tenant filter first"]
    DOCS["documents"] --> CH["chunk with overlap"] --> EMB["embed"] --> IDX[("vector index")]
    IDX --> RET
    RET --> PR["prompt: instructions +<br>delimited chunks + question"]
    PR --> LOOP["model and tool loop<br>validated calls, step limit"]
    LOOP --> ANS["answer with citations"]
    EVAL["eval set and release gate"] -. "run on every change" .-> LOOP
```

## Where languages differ

The contracts are identical. Python and JavaScript receive tool arguments as dicts or objects and must check types at runtime, Go decodes into typed values but JSON numbers still arrive as `float64`.

## Lessons

<!-- generated:lessons -->
| Topic | Node.js | Python | Go |
|---|---|---|---|
| Vector search | [13.01](../../tracks/node/13-ai/01-vector-search/README.md) | [13.01](../../tracks/python/13-ai/01-vector-search/README.md) | [13.01](../../tracks/go/13-ai/01-vector-search/README.md) |
| Text chunking for retrieval | [13.02](../../tracks/node/13-ai/02-text-chunking/README.md) | [13.02](../../tracks/python/13-ai/02-text-chunking/README.md) | [13.02](../../tracks/go/13-ai/02-text-chunking/README.md) |
| Tool calls and the agent loop | [13.03](../../tracks/node/13-ai/03-tool-call-loop/README.md) | [13.03](../../tracks/python/13-ai/03-tool-call-loop/README.md) | [13.03](../../tracks/go/13-ai/03-tool-call-loop/README.md) |
| An evaluation harness | [13.04](../../tracks/node/13-ai/04-eval-harness/README.md) | [13.04](../../tracks/python/13-ai/04-eval-harness/README.md) | [13.04](../../tracks/go/13-ai/04-eval-harness/README.md) |
<!-- /generated:lessons -->

## Go deeper

[AI backends guide](../../guides/ai-backends.md), [AI engineering resources](../../docs/learning-resources/ai-engineering.md), [RAG system design](../../docs/architecture/rag-system.md), [LLM gateway design](../../docs/architecture/llm-gateway.md), [llm-client project](../../projects/llm-client/README.md).
