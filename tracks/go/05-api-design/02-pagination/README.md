# Cursor pagination

Offset pagination (`LIMIT 20 OFFSET 40`) gets slower on deep pages and skips or repeats rows when data changes between requests. **Keyset (cursor) pagination** continues after the last row seen, so it stays fast and stable.

## Your task

Items are `Item{ID int}` sorted by ascending unique `ID`.

- `EncodeCursor(id int) string` returns base64url (`base64.RawURLEncoding`) of the JSON `{"id":<id>}`.
- `DecodeCursor(cursor string) (int, error)` returns the id, or `ErrInvalidCursor` for bad base64, bad JSON, or a missing or non-integer `id`.
- `Paginate(items []Item, limit int, cursor string) (Page, error)` returns `Page{Items []Item, NextCursor string}`. An empty `cursor` means the first page.
  - `limit` is clamped to 1 to 100.
  - With a cursor, return items with `ID` greater than the cursor's id.
  - `NextCursor` encodes the last returned item's id, or is `""` when there are no more items. Determine "no more" by looking one item past the page.
  - `Items` is never `nil`; an empty page has a non-nil empty slice.

## Run

```bash
npm run go -- check 05.02
```

Background: [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
