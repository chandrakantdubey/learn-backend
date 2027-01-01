# AI engineering

Building products on top of language models is mostly backend engineering with a new kind of dependency: slow, costly, non-deterministic and easy to attack. This page lists where to learn the model-specific parts. The system-level skills (timeouts, retries, queues, authorization, observability) are in the other topic pages and the [AI backends guide](../../guides/ai-backends.md).

## What to learn, in order

1. How models work at the level a user of an API needs: tokens, context windows, sampling, embeddings, cost and latency.
2. Calling a model API well: streaming, structured output, tool calls, errors and rate limits.
3. Retrieval: chunking, embeddings, vector and keyword search, reranking, permissions.
4. Agents and tools: loops, validation, least privilege, human approval.
5. Evaluation: datasets, scorers, regression gates, production sampling.
6. Operating it: tracing, cost control, caching, fallbacks, security.

## Understand the models

- [Neural Networks: Zero to Hero](https://karpathy.ai/zero-to-hero.html): Andrej Karpathy builds a GPT from scratch in code.
- [3Blue1Brown neural networks](https://www.3blue1brown.com/topics/neural-networks): the clearest visual explanation of the math.
- [The Illustrated Transformer](https://jalammar.github.io/illustrated-transformer/) by Jay Alammar.
- [What are embeddings?](https://vickiboykis.com/what_are_embeddings/) by Vicki Boykis: a free book on vectors and similarity.
- [Hugging Face LLM course](https://huggingface.co/learn/llm-course).

## Official API documentation

- [Anthropic documentation](https://platform.claude.com/docs/) and [OpenAI documentation](https://developers.openai.com/api/docs/overview): messages, streaming, tool use, structured output, rate limits and errors. Read the error and rate-limit pages before writing a client ([client project](../../projects/llm-client/README.md)).
- [OpenAI embeddings guide](https://developers.openai.com/api/docs/guides/embeddings).
- [Model Context Protocol](https://modelcontextprotocol.io/): an open standard for exposing tools and data to models.
- Cookbooks with runnable examples: [Anthropic cookbook](https://github.com/anthropics/anthropic-cookbook), [OpenAI cookbook](https://developers.openai.com/cookbook).
- [Prompt Engineering Guide](https://www.promptingguide.ai/) and the [Anthropic prompt engineering interactive tutorial](https://github.com/anthropics/prompt-eng-interactive-tutorial).

## Retrieval and vector search

- [pgvector](https://github.com/pgvector/pgvector): vector similarity inside PostgreSQL, usually the right first choice.
- [Pinecone learning center](https://www.pinecone.io/learn/): articles on chunking, hybrid search, reranking and evaluation.
- Practice: [vector search](../../tracks/node/13-ai/01-vector-search/README.md) and [chunking](../../tracks/node/13-ai/02-text-chunking/README.md) lessons, the [search-engine project](../../projects/search-engine/README.md) for BM25, and the [RAG system design](../architecture/rag-system.md).

## Agents and tools

- [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) (Anthropic): when to use a workflow and when an agent, and the common patterns.
- [LLM Powered Autonomous Agents](https://lilianweng.github.io/posts/2023-06-23-agent/) by Lilian Weng.
- Practice: the [tool-call loop lesson](../../tracks/node/13-ai/03-tool-call-loop/README.md).

## Evaluation

- [Your AI product needs evals](https://hamel.dev/blog/posts/evals/) by Hamel Husain: the practical case for error analysis and simple evals.
- [Patterns for building LLM-based systems](https://eugeneyan.com/writing/llm-patterns/) by Eugene Yan.
- Tools: [promptfoo](https://www.promptfoo.dev/), [Ragas](https://docs.ragas.io/) and [OpenAI evals](https://github.com/openai/evals).
- Practice: the [eval harness lesson](../../tracks/node/13-ai/04-eval-harness/README.md).

## Production concerns

- [Building LLM applications for production](https://huyenchip.com/2023/04/11/llm-engineering.html) by Chip Huyen: cost, latency, prompt versioning and evaluation.
- [OWASP Top 10 for LLM applications](https://genai.owasp.org/llm-top-10/): prompt injection, insecure output handling, excessive agency and the rest.
- [Simon Willison's weblog](https://simonwillison.net/): a running, practical record of what works and what breaks, including prompt injection.
- Local and self-hosted models: [Ollama](https://ollama.com/) for running models on a laptop and [vLLM](https://docs.vllm.ai/) for serving them.
- Frameworks, once you know what they hide: [LangChain](https://docs.langchain.com/oss/python/langchain/overview) and [LlamaIndex](https://developers.llamaindex.ai/).

## Practice in this repository

| Topic | Where |
|---|---|
| Streaming, tool calls, structured output | [llm-client project](../../projects/llm-client/README.md) |
| Vector search, chunking, tool loop, evals | the [AI backends module](../../curriculum/ai/README.md) in [Node.js](../../tracks/node/13-ai/README.md), [Python](../../tracks/python/13-ai/README.md) and [Go](../../tracks/go/13-ai/README.md) |
| System design | [RAG system](../architecture/rag-system.md), [LLM gateway](../architecture/llm-gateway.md) |
| Rate limits, breakers, retries | [token bucket](../../tracks/node/05-api-design/05-rate-limiting/README.md), [circuit breaker](../../tracks/node/09-reliability/02-circuit-breaker/README.md), [retry](../../tracks/node/02-async/03-retry-with-backoff/README.md) |
