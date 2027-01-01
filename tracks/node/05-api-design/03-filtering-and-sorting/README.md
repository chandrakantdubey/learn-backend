# Filtering and sorting safely

`GET /products?status=active&minPrice=10&sort=-price,name&limit=25` is a query language you expose to the internet. Every part must be checked against an allow-list, because the natural way to implement it, string-concatenating the sort field into SQL, is an injection hole.

## Concepts

- Column names and sort directions cannot be bound as SQL parameters. They must come from your own allow-list, never from the request. Values are always bound parameters.
- `sort=-price,name` means price descending, then name ascending. A `-` prefix means descending.
- Every filter has a type. `minPrice=abc` is a client error, not `NaN` in a query.
- Repeated or unknown parameters are errors, not ignored: silently ignoring `?stauts=active` returns unfiltered data that looks like a filtered result.
- Always apply a maximum `limit`.

## Your task

`parseListQuery(query, config)` where `query` is a plain object of strings and `config` is:

```js
{
  sortable: ['price', 'name', 'createdAt'],
  defaultSort: '-createdAt',
  maxLimit: 100,
  defaultLimit: 20,
  filterable: {
    status:   { type: 'enum', values: ['active', 'archived'] },
    minPrice: { type: 'number', column: 'price', op: '>=' },
    inStock:  { type: 'bool', column: 'in_stock' },
    q:        { type: 'string', column: 'name', op: 'LIKE' },
  },
}
```

Returns `{ sort: [{ field, dir }], filters: [{ name, value }], limit }`, where `filters` follow the order of `config.filterable`, not the order in the query. Types: `string`, `enum`, `number`, `int`, `bool` (`true`/`false`). Parameters other than `sort`, `limit` and the filter names produce an error.

On any problem throw `QueryError` whose `errors` is an array of `{ param, message }`, one per bad parameter. `sort` fields must be in `sortable`; duplicates are an error. `limit` must be an integer from 1 to `maxLimit`.

`toSql(parsed, config, table, columnMap)`: build `{ sql, params }`:

```sql
SELECT * FROM products WHERE status = ? AND price >= ? ORDER BY price DESC, name ASC LIMIT ?
```

- Use `config.filterable[name].column ?? name` and `.op ?? '='`. For `LIKE`, bind `%value%` with `%`, `_` and `\` escaped by a backslash, and add ` ESCAPE '\'` after the placeholder.
- `columnMap` maps sort field names to column names (`{ createdAt: 'created_at' }`); fields not in the map use their own name. Table and column names come only from config and `columnMap`.
- Omit `WHERE` when there are no filters. Bool values bind as `1`/`0`.

## Run

```bash
npm run check -- 05.03
```

## Going deeper

[HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
