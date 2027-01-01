# 13 AI backends

Four lessons on the code around a language model that you can test without calling one: vector search, chunking for retrieval, the validated tool-call loop and an evaluation harness. Read the [AI backends guide](../../../guides/ai-backends.md) alongside, and the [llm-client project](../../../projects/llm-client/README.md) for streaming and tool calls over HTTP.

| Lesson | You build |
|---|---|
| [01 Vector search](01-vector-search/README.md) | cosine similarity and a filtered top-k index |
| [02 Text chunking](02-text-chunking/README.md) | overlapping chunks for retrieval |
| [03 Tool-call loop](03-tool-call-loop/README.md) | schema validation and a step-limited agent loop |
| [04 Eval harness](04-eval-harness/README.md) | scorers, run comparison and a release gate |

The same lessons exist in the [Python](../../python/README.md) and [Go](../../go/README.md) tracks.

## Lessons

<!-- generated:lessons -->
| Lesson | Run |
|---|---|
| [13.01 Vector search](01-vector-search/README.md) | `npm run node -- check 13.01` |
| [13.02 Text chunking for retrieval](02-text-chunking/README.md) | `npm run node -- check 13.02` |
| [13.03 Tool calls and the agent loop](03-tool-call-loop/README.md) | `npm run node -- check 13.03` |
| [13.04 An evaluation harness](04-eval-harness/README.md) | `npm run node -- check 13.04` |
<!-- /generated:lessons -->
