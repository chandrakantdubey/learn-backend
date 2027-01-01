# Cursor pagination

Offset pagination (`LIMIT 20 OFFSET 40`) gets slower on deep pages and skips or repeats rows when data changes between requests. **Keyset (cursor) pagination** continues after the last row seen, so it stays fast and stable.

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
