# Cursor pagination

Offset pagination (`LIMIT 20 OFFSET 40`) gets slower on deep pages and skips or repeats rows when data changes between requests. **Keyset (cursor) pagination** continues after the last row seen, so it stays fast and stable.

<!-- diagram:05-api-design/02-pagination -->
*Figure: an offset page shifts when a row is inserted before it, so the client sees an item twice. A cursor page continues after the last id seen and is unaffected.*

```mermaid
flowchart LR
    subgraph Offset["OFFSET 3 LIMIT 3"]
        direction TB
        O1["page 1: ids 1, 2, 3"] --> O2["row 0 inserted"]
        O2 --> O3["page 2 starts at row 4:<br>ids 3, 4, 5 (3 repeats)"]
    end
    subgraph Cursor["after id 3, LIMIT 3"]
        direction TB
        K1["page 1: ids 1, 2, 3<br>cursor = 3"] --> K2["row 0 inserted"]
        K2 --> K3["page 2: WHERE id > 3:<br>ids 4, 5, 6"]
    end
```
<!-- /diagram:05-api-design/02-pagination -->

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
