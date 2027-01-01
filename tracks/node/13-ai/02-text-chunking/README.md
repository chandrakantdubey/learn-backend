# Text chunking for retrieval

Models read a limited amount of text, and one embedding per whole document blurs its meaning. RAG systems split documents into **chunks**, embed each, and retrieve only the relevant ones. Chunks that are too big dilute meaning and waste the prompt budget. Chunks that are too small lose context. Neighboring chunks **overlap** so a sentence cut at a boundary still appears whole in one of them.

## Your task

`chunkText(text, { size, overlap = 0 })` splits on whitespace into words and returns an array of `{ text, start, end }`:

- Each chunk has at most `size` words. `start` is the index of its first word and `end` the index after its last word, so `words.slice(start, end)` is the chunk. `text` is those words joined by a single space.
- The next chunk starts `size - overlap` words after the previous start. Stop as soon as a chunk reaches the last word, so the final chunk is never a pure repeat of the previous tail.
- Empty or whitespace-only text returns `[]`. Text with at most `size` words returns one chunk.
- `size` must be a positive integer and `overlap` an integer with `0 <= overlap < size`, otherwise throw `RangeError`.

Real systems count **tokens**, not words, and prefer splitting at paragraph and sentence boundaries. The word version keeps the idea testable without a tokenizer.

## Run

```bash
npm run check -- 13.02
```

Background: [AI backends guide](../../../../guides/ai-backends.md), [RAG system design](../../../../docs/architecture/rag-system.md).
