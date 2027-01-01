# Vector search

Embedding models turn text (or images) into vectors so that similar meaning means nearby vectors. Retrieval-augmented generation (RAG), semantic search and recommendations all start with the same step: find the `k` stored vectors closest to a query vector. Production systems use an approximate index (HNSW, IVF) in `pgvector` or a vector database. Underneath is the exact search you build here.

<!-- diagram:13-ai/01-vector-search -->
*Figure: the query is embedded into the same vector space as the stored chunks. The metadata filter runs before ranking, so a tenant only ever ranks its own rows and still gets k results.*

```mermaid
flowchart LR
    Q["question"] --> E["embed: vector q"]
    E --> F{"filter by metadata<br>tenant = acme, lang = en"}
    DB[("index: id, vector, metadata")] --> F
    F --> S["score = cosine(q, v)<br>for each remaining row"]
    S --> K["sort by score, ties by id<br>return top k"]
```
<!-- /diagram:13-ai/01-vector-search -->

## Concepts

- **Cosine similarity** of `a` and `b` is `dot(a, b) / (|a| * |b|)`, in the range -1 to 1. It ignores vector length and compares direction. If either vector is all zeros the similarity is `0`.
- If every stored vector is normalized to length 1, cosine similarity is just the dot product. Many embedding APIs return normalized vectors.
- **Metadata filtering**: restrict the search to rows that match (tenant, language, document type) *before* ranking. Searching first and filtering afterwards can return fewer than `k` results. Filtering is also a security boundary: one tenant must never see another tenant's chunks.
- Exact search costs `O(n * d)` per query. It is fine up to roughly hundreds of thousands of vectors, and it is the baseline to measure approximate indexes against (recall at `k`).

## Your task

- `cosineSimilarity(a, b)`: throw a `RangeError` if the lengths differ.
- `createIndex(dimensions)` returns an object with:
  - `add(id, vector, metadata = {})`: throws `RangeError` when `vector.length !== dimensions`. Adding an existing id replaces it. The index stores a copy of the vector.
  - `remove(id)` returns whether something was removed.
  - `size`.
  - `search(query, k, { filter } = {})`: returns up to `k` results `{ id, score, metadata }`, best score first. Ties are broken by id in ascending string order. `filter(metadata)` is applied before ranking, so a filter never causes fewer than `k` results when `k` matching vectors exist. `k < 1` returns `[]`. A query with the wrong length throws `RangeError`.

## Run

```bash
npm run check -- 13.01
```

Background: [AI backends guide](../../../../guides/ai-backends.md), [RAG system design](../../../../docs/architecture/rag-system.md).
