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

Items are dicts with a unique, ascending integer `id` (the list is already sorted by `id`).

- `encode_cursor(last_id)` returns an opaque URL-safe string: base64url of the JSON `{"id": last_id}` without `=` padding.
- `decode_cursor(cursor)` returns the id. Raise `ValueError` for anything that is not a valid cursor (bad base64, bad JSON, missing or non-integer `id`).
- `paginate(items, limit=20, cursor=None)` returns `{"items": [...], "next_cursor": str | None}`.
  - `limit` is clamped to the range 1 to 100.
  - With a cursor, return items whose `id` is greater than the cursor's id.
  - `next_cursor` is the cursor for the last returned item, or `None` when there are no more items. Fetch `limit + 1` items internally to know, rather than guessing.

## Run

```bash
npm run py -- check 05.02
```

Background: [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
