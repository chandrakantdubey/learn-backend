# Pagination

A list endpoint that returns every row works in development and takes the service down in production. Every collection endpoint needs a bounded page.

## Offset pagination

`?page=3&pageSize=20` maps to `LIMIT 20 OFFSET 40`. Simple, supports "jump to page N" and a total count. Two weaknesses: the database still scans and discards `OFFSET` rows (cost grows with the page number), and rows inserted or deleted between requests shift the window so items repeat or vanish.

## Cursor (keyset) pagination

`?after=<cursor>&limit=20` maps to `WHERE id > :last_id ORDER BY id LIMIT 21`. Cost is constant with an index, and inserts do not disturb a reader's position. The cost is no random access to page N. The cursor is opaque to clients (base64url of JSON) so you can change its content later, but it is **not** secret or tamper-proof: validate it on every request.

Fetch `limit + 1` rows. If you got the extra row there is a next page; return only `limit` rows and set `nextCursor` from the last returned row.

## Your task

- `paginateOffset(items, { page = 1, pageSize = 20, maxPageSize = 100 })` returns `{ data, page, pageSize, total, totalPages }`. `page` and `pageSize` must be integers `>= 1` and `pageSize <= maxPageSize`, otherwise throw `RangeError`. A page past the end returns `data: []`. `totalPages` is at least 0 (`0` for empty input).
- `encodeCursor(id)` returns base64url of `JSON.stringify({ id })`.
- `decodeCursor(cursor)` returns the id; throws `CursorError` (provided) for anything that is not valid base64url JSON of the form `{ id: <finite number> }`.
- `paginateCursor(items, { after, limit = 20, maxLimit = 100 })` where `items` have numeric `id` and are sorted ascending by `id`. Returns `{ data, nextCursor }` with `nextCursor === null` on the last page. `limit` must be an integer `1..maxLimit` or `RangeError`. Use only items with `id > decoded id`; do not use array positions.

## Run

```bash
npm run check -- 05.02
```

## Going deeper

[HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
