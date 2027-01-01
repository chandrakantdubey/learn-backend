# Full-text search engine in Python

Specification: [../README.md](../README.md). The specification writes the API in JavaScript names; this page gives the Python API.

```bash
npm run project -- search-engine --lang python              # test your starter
npm run project -- search-engine --lang python --reference  # test the reference
```

Edit `starter/search_engine.py`. `STOP_WORDS` and the dataclasses are provided. Implement `tokenize`, the `Index` methods and `load_index`.

## API

| Specification (JavaScript) | Python |
|---|---|
| `STOP_WORDS` (a `Set`) | `STOP_WORDS` (a `frozenset`) |
| `tokenize(text)` returns `{ term, position, start, end }` objects | `tokenize(text) -> list[Token]`, `Token(term, position, start, end)`. Offsets are indexes into the Python `str`, so `text[t.start:t.end]` is the original spelling. |
| `createIndex({ k1, b })` | `create_index(k1=1.2, b=0.75) -> Index` (also `Index(k1, b)`) |
| `add(id, text)` | `add(id, text) -> None` |
| `remove(id)` | `remove(id) -> bool` |
| `search(query, { limit, snippets })` | `search(query, limit=10, snippets=False) -> list[SearchResult]`. `SearchResult(id, score, snippet=None)`; `snippet` stays `None` unless `snippets=True`. |
| `RangeError` for a bad `limit` | `ValueError` unless `limit` is an `int` (not a `bool`) and at least 1 |
| `suggest(prefix, limit = 5)` | `suggest(prefix, limit=5) -> list[str]` |
| `stats()` returns `{ documents, terms, avgDocLength }` | `stats() -> Stats(documents, terms, avg_doc_length)` |
| `serialize()` | `serialize() -> str` (JSON) |
| `loadIndex(json)` | `load_index(data) -> Index` |

## Notes

- **Tokenizer.** Python's `re` has no `\p{L}`. For `str` patterns, `[^\W_]+` matches runs of characters for which `str.isalnum()` is true, which is letters and digits in any script. Use it, or scan with `unicodedata.category`.
- **Lower-casing** is `str.lower()`.
- **Query clauses.** The regular expression `([+-]?)(?:"([^"]*)"|(\S+))` with `re.finditer` splits a query into clauses. An unclosed quote falls through to the `\S+` branch, so `"quick brown` means the chunk `"quick` followed by `brown`.
- **Sorting** ranks by score descending, then id ascending: `sort(key=lambda h: (-h.score, h.id))`.
- **Snippets** count characters as Python code points. Escape `& < > " '` as `&amp; &lt; &gt; &quot; &#39;` yourself; `html.escape` writes `&#x27;` for the apostrophe.
- **Rounding of scores** needs no care: compare with a tolerance of `1e-9`, as the tests do.
- Standard library only (`re`, `math`, `json`, `dataclasses`).
