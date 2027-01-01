# JSON at the boundary

Every request body is untrusted text. Parsing it must never throw into your request handler uncaught, and anything you hash, sign or compare needs a canonical form.

## Concepts

- `JSON.parse` throws `SyntaxError` on malformed input. Catch it at the boundary and turn it into a 400.
- `JSON.parse('null')`, `'1'` and `'"x"'` are valid JSON. A body that must be an object needs a shape check after parsing.
- `JSON.stringify` skips `undefined`, turns `NaN`/`Infinity` into `null`, and throws on `BigInt` and circular references.
- Object key order is not part of JSON semantics. Two equal objects can serialize differently, so signatures and cache keys need a canonical serialization with sorted keys.

```js
JSON.stringify({ b: 1, a: undefined, c: NaN }); // '{"b":1,"c":null}'
```

## Your task

- `safeJsonParse(text)` returns `{ ok: true, value }` or `{ ok: false, error }` where `error` is a string. Never throws.
- `parseJsonObject(text)` does the same but additionally fails with error `"expected a JSON object"` unless the value is a plain object (not `null`, not an array).
- `stableStringify(value)` serializes with keys sorted lexicographically at every depth. Arrays keep order. Semantics otherwise match `JSON.stringify` (drop `undefined` object values, `null` for `undefined` in arrays).

## Run

```bash
npm run check -- 01.03
```

## Going deeper

[Node.js runtime guide](../../../../guides/node-runtime-guide.md).
