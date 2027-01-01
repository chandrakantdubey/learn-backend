# Full-text search engine in Go

Specification: [../README.md](../README.md). The specification writes the API in JavaScript names; this page gives the Go API.

```bash
npm run project -- search-engine --lang go              # test your starter
npm run project -- search-engine --lang go --reference  # test the reference
```

Edit `starter/search.go` (package `searchengine`). `StopWords`, the types, the options and `ErrInvalidLimit` are provided. Implement `Tokenize`, the `Index` methods and `LoadIndex`.

## API

| Specification (JavaScript) | Go |
|---|---|
| `STOP_WORDS` | `StopWords map[string]bool` |
| `tokenize(text)` | `Tokenize(text string) []Token`. `Token{Term string; Position, Start, End int}`. `Start` and `End` are **byte** offsets, so `text[t.Start:t.End]` is the original spelling. |
| `createIndex({ k1, b })` | `NewIndex(p Params) *Index`. `Params{K1, B float64}`; `DefaultParams` is `{1.2, 0.75}`. |
| `add(id, text)` | `(*Index).Add(id, text string)` |
| `remove(id)` | `(*Index).Remove(id string) bool` |
| `search(query, { limit, snippets })` | `(*Index).Search(query string, opts ...SearchOption) ([]Result, error)`. Options: `WithLimit(n)` and `WithSnippets()`. `Result{ID string; Score float64; Snippet string}`; `Snippet` is empty unless `WithSnippets()` was passed. |
| `RangeError` for a bad `limit` | `ErrInvalidLimit` when `WithLimit(n)` has `n < 1` (check with `errors.Is`). Other JavaScript cases (`1.5`, `'3'`, `NaN`) cannot occur with an `int`. |
| `suggest(prefix, limit = 5)` | `(*Index).Suggest(prefix string, limit int) []string` (pass 5 for the default) |
| `stats()` | `(*Index).Stats() Stats`. `Stats{Documents, Terms int; AvgDocLength float64}` |
| `serialize()` | `(*Index).Serialize() (string, error)` |
| `loadIndex(json)` | `LoadIndex(data string) (*Index, error)` |

`Search` returns an empty, non-nil slice when nothing matches.

## Notes

- **Tokenizer.** Walk the string with `for i, r := range text` and treat `unicode.IsLetter(r) || unicode.IsNumber(r)` as a word character. `strings.ToLower` lower-cases a term.
- **Query clauses.** Go's `regexp` (RE2) has `\S` only for ASCII white space, so the reference scans the query by hand with `unicode.IsSpace`. The rules are the ones of the JavaScript regular expression `([+-]?)(?:"([^"]*)"|(\S+))`: a sign counts only when a non-space character follows it, and an unclosed quote is an ordinary chunk.
- **Map order.** `range` over a map is random. Scores are summed clause by clause in query order, ranking sorts by score then id, and `Serialize` writes documents in insertion order (keep a sequence number per document), so results are deterministic.
- **Snippets** count characters as runes: the window is at most 30 runes before and after the first matching token. Slice by byte offsets, but move the window edges with `utf8.DecodeRuneInString` and `utf8.DecodeLastRuneInString`. `strings.NewReplacer("&", "&amp;", ...)` does the HTML escaping (`'` becomes `&#39;`).
- **Concurrency.** The index is not safe for concurrent use; the tests use it from one goroutine.
- Standard library only.
