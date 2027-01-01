# Text chunking for retrieval

Models read a limited amount of text, and one embedding per whole document blurs its meaning. RAG systems split documents into **chunks**, embed each, and retrieve only the relevant ones. Chunks that are too big dilute meaning and waste the prompt budget. Chunks that are too small lose context. Neighboring chunks **overlap** so a sentence cut at a boundary still appears whole in one of them.

<!-- diagram:13-ai/02-text-chunking -->
*Figure: chunks of `size` words start every `size - overlap` words, so a sentence cut at one boundary appears whole in the next chunk. The last chunk ends exactly at the last word.*

```mermaid
flowchart LR
    W["words w0 .. w9<br>size 4, overlap 2"] --> C1["chunk 1: w0 w1 w2 w3"]
    C1 --> C2["chunk 2: w2 w3 w4 w5"]
    C2 --> C3["chunk 3: w4 w5 w6 w7"]
    C3 --> C4["chunk 4: w6 w7 w8 w9<br>reaches the end: stop"]
```
<!-- /diagram:13-ai/02-text-chunking -->

## Your task

`ChunkText(text string, size, overlap int) ([]Chunk, error)` splits on whitespace (`strings.Fields`) and returns chunks `Chunk{Text string; Start, End int}`:

- Each chunk has at most `size` words. `Start` is the index of its first word and `End` the index after its last word, so `words[Start:End]` is the chunk. `Text` is those words joined by one space.
- The next chunk starts `size - overlap` words after the previous start. Stop as soon as a chunk reaches the last word, so the final chunk is never a pure repeat of the previous tail.
- Empty or whitespace-only text returns an empty non-nil slice. Text with at most `size` words returns one chunk.
- `size` must be positive and `0 <= overlap < size`, otherwise return `ErrInvalidOptions`.

Real systems count **tokens** (not words) and prefer paragraph and sentence boundaries. The word version keeps the idea testable without a tokenizer.

## Run

```bash
npm run go -- check 13.02
```

Background: [JavaScript version](../../../node/13-ai/02-text-chunking/README.md), [AI backends guide](../../../../guides/ai-backends.md).
