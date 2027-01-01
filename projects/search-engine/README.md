# Full-text search engine (inverted index and BM25)

Build the heart of Lucene, Elasticsearch and SQLite FTS: an **inverted index** that maps each word to the documents containing it, a **BM25** ranking function that scores how well a document matches, and a small query language with phrases, required and excluded terms. Plus highlighted snippets, autocomplete and serialization.

## Background

**Inverted index.** A normal ("forward") index maps document to words. To search you flip it: map each *term* to a *postings list*: the documents that contain it and the positions where it occurs.

```text
doc 1: "the quick brown fox"          quick -> { 1: [0], 3: [0, 1] }
doc 2: "the lazy dog"                 fox   -> { 1: [2], 3: [2] }
doc 3: "quick quick fox jumps"        lazy  -> { 2: [1] }
```

Looking up a term is a hash lookup; combining terms is set arithmetic on postings. Positions make phrase queries possible: `"quick brown"` matches where `brown` is at `quick`'s position plus one.

**Analysis.** Text is turned into terms before indexing and before querying, the same way both times: lower-case, split into runs of letters and digits (Unicode aware), drop very common *stop words* (`the`, `of`, ...). A position counts **every** token, including stop words, so `"state of the art"` can still match as a phrase: `state` at 0, `art` at 3.

**BM25** scores a document `d` for a query term `t`:

```text
idf(t)      = ln(1 + (N - n + 0.5) / (n + 0.5))         N = documents, n = documents containing t
tfNorm      = tf * (k1 + 1) / (tf + k1 * (1 - b + b * dl / avgdl))
score(d, t) = idf(t) * tfNorm
```

`tf` is how often `t` occurs in `d`, `dl` is the document's length in indexed terms (stop words excluded), `avgdl` the mean length. `k1 = 1.2` controls how fast repeated occurrences saturate; `b = 0.75` controls length normalization (long documents are penalized because they match more by chance). A query's score for a document is the sum over its terms. Rare terms (high idf) matter more than common ones.

## Query language

```text
quick fox            optional terms: documents matching any, ranked by score
+quick +fox          required terms: every one must match
quick -brown         excluded: documents containing it are dropped
"quick brown"        phrase: the terms adjacent (same relative positions as in the phrase)
-"lazy dog"          excluded phrase
state-of-the-art     a chunk that tokenizes to several terms is treated as a phrase
```

- A clause is a term or a phrase, optionally prefixed with `+` or `-`. Clauses are separated by whitespace (quotes group words).
- Clauses with no indexable tokens (for example `the`) are ignored. Identical clauses (same prefix and same terms with the same offsets) count once, so `quick quick` scores like `quick`. A query with no positive clause (only excluded or empty) returns nothing.
- A phrase clause is scored like a single term whose `tf` is the number of phrase occurrences in the document and whose `n` is the number of documents containing the phrase.
- A document must match every `+` clause, no `-` clause, and, if there are no `+` clauses, at least one optional clause. Its score sums BM25 over its matching `+` and optional clauses.

*Figure: documents are tokenized into an inverted index of postings. A query is parsed, its terms are looked up, candidates are scored with BM25, and snippets show the matching text.*

```mermaid
flowchart LR
    subgraph Indexing
        direction TB
        D["document"] --> TOK["tokenize, lowercase"] --> POST[("inverted index<br>term -> doc ids + positions")]
    end
    subgraph Query
        direction TB
        Q["query string"] --> PQ["parse: terms, phrases,<br>AND, OR, NOT"] --> LOOK["look up postings"] --> SC["BM25 score, rank"] --> SN["snippets"]
    end
    POST --> LOOK
```

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- search-engine`).

1. `tokenize(text)` returns `[{ term, position, start, end }]` for every token **including stop words**? No: it returns only indexable tokens, but `position` is the token's index among *all* tokens, and `start`/`end` are character offsets in the original string (`text.slice(start, end)` is the original spelling). A token is a maximal run of `\p{L}` or `\p{N}` characters; `term` is its lower-case form. Stop words: `a an and are as at be but by for if in into is it no not of on or such that the their then there these they this to was will with`.
2. `createIndex({ k1 = 1.2, b = 0.75 })` returns:
   - `add(id, text)`: index a document (string id). Adding an existing id replaces the old document.
   - `remove(id)`: returns `true` if it existed. Removing must clean the postings so `stats().terms` shrinks.
   - `search(query, { limit = 10, snippets = false })`: returns `[{ id, score, snippet? }]`, best first, ties by id ascending. `limit` must be an integer >= 1 (`RangeError`).
   - Snippets: a window of the original text around the first matching token, from at most 30 characters before to at most 30 characters after it, with `…` at a cut end, HTML-escaped (`& < > " '`), and every matching token inside the window wrapped in `<b>...</b>`. Matching means the token's term is one of the query's positive terms. If nothing matches in the text (cannot happen for a hit) return the start of the document.
   - `suggest(prefix, limit = 5)`: indexed terms starting with the lower-cased `prefix`, ordered by document frequency descending then alphabetically.
   - `stats()`: `{ documents, terms, avgDocLength }`.
   - `serialize()` returns a JSON string; `loadIndex(json)` restores an index with identical search results.

## Tips

- Store `postings: Map<term, Map<docId, positions[]>>` and `docs: Map<id, { text, length, terms }>`.
- Phrase matching: take the positions of the first term, and for each start position `p` check that term `i` occurs at `p + (offset_i - offset_0)`. Use a `Set` of positions for the other terms.
- Compute document frequency from the postings (`postings.get(term).size`), never cache it separately.
- For snippets, walk through the document's tokens (from `tokenize`) that fall inside the window, copying escaped text between them.

## Stretch goals

Stemming (Porter), prefix queries (`qui*`), fuzzy matching (edit distance 1 with a trie), field boosts (title versus body), an on-disk segment format with compressed postings (delta + varint encoding), `AND` / `OR` / parentheses, faceting, a WebSocket-driven search-as-you-type UI.
