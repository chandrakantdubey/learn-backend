# Vector search

Embedding models turn text (or images) into vectors so that similar meaning means nearby vectors. Retrieval-augmented generation (RAG), semantic search and recommendations all begin by finding the `k` stored vectors closest to a query vector. Production systems use an approximate index (HNSW, IVF) in `pgvector` or a vector database. Underneath is the exact search you build here.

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

- **Cosine similarity** of `a` and `b` is `dot(a, b) / (|a| * |b|)`, from -1 to 1. It compares direction and ignores length. If either vector is all zeros the similarity is `0`.
- **Metadata filtering** restricts the search to matching rows *before* ranking, so a filter never returns fewer than `k` results when `k` matches exist. It is also a security boundary: one tenant must never see another tenant's chunks.
- Exact search costs `O(n * d)` per query. It is fine up to hundreds of thousands of vectors and is the baseline for measuring approximate indexes (recall at `k`).

## Your task

- `CosineSimilarity(a, b []float64) (float64, error)` returns `ErrDimension` when the lengths differ.
- `NewIndex(dimensions int) *Index` with:
  - `Add(id string, vector []float64, metadata map[string]any) error`: `ErrDimension` if the length is wrong. An existing id is replaced. Store a copy of the vector.
  - `Remove(id string) bool`.
  - `Size() int`.
  - `Search(query []float64, k int, filter func(map[string]any) bool) ([]Hit, error)`: up to `k` hits `Hit{ID string; Score float64; Metadata map[string]any}`, best first, ties broken by id ascending. `filter` may be `nil`. It is applied before ranking. `k < 1` returns an empty non-nil slice. A query of the wrong length returns `ErrDimension`.

## Run

```bash
npm run go -- check 13.01
```

Background: [JavaScript version](../../../node/13-ai/01-vector-search/README.md), [AI backends guide](../../../../guides/ai-backends.md), [RAG system design](../../../../docs/architecture/rag-system.md).
