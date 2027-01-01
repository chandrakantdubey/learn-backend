# Reshaping data

Backend code spends most of its time turning one shape of data into another: database rows into API responses, request bodies into domain objects, lists into lookup tables. This lesson covers the four operations you will write most often.

## Concepts

- `Map` keeps insertion order and accepts any key type. Use it instead of a plain object when keys come from user input: `{}["__proto__"]` and `{}["constructor"]` are real properties, a `Map` has none.
- Never mutate arguments. A function that returns a new object can be called twice with the same result; one that mutates its input cannot.
- Responses should expose an allow-list of fields (`pick`), not a deny-list (`omit`). A deny-list leaks every column you add later.

```js
const rows = [{ id: 1, team: 'a' }, { id: 2, team: 'b' }, { id: 3, team: 'a' }];

const byTeam = new Map();
for (const row of rows) {
  if (!byTeam.has(row.team)) byTeam.set(row.team, []);
  byTeam.get(row.team).push(row);
}
// Map { 'a' => [row1, row3], 'b' => [row2] }
```

## Your task

Implement in `exercise.mjs`:

- `groupBy(items, keyFn)` returns a `Map` from key to array of items, preserving order.
- `indexBy(items, keyFn)` returns a `Map` from key to the item. On duplicate keys the last item wins.
- `countBy(items, keyFn)` returns a `Map` from key to count.
- `pick(obj, keys)` returns a new object with only the listed keys that exist on `obj` (own properties only).
- `omit(obj, keys)` returns a new object without the listed keys. Neither may mutate `obj`.

## Run

```bash
npm run check -- 01.01
```

## Pitfall

`pick({}, ['__proto__'])` must not touch the prototype. Check own properties with `Object.hasOwn`.

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md).
