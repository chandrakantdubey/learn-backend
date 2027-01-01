# Input validation

Everything that enters the service (body, query, headers, path) is untrusted. Validation turns "some JSON" into "a value that satisfies the contract", or a list of precise problems the client can fix.

## Concepts

- Validate shape and type first, then ranges and formats, then business rules. Business rules (stock available, email unique) need state and live in the domain layer; do not mix them into the schema.
- Do not coerce silently. `"5"` is not the integer `5`; `1.5` is not an integer; `NaN` and `Infinity` are not valid JSON numbers but can appear after arithmetic.
- Report all errors at once with a path (`address.zip`, `tags[2]`) and a stable `code`.
- Strip unknown properties from the output (or reject them). Copying `req.body` straight into a database row enables mass assignment: a client sends `{"role":"admin"}`.
- Never use `typeof x === 'object'` alone; `null` and arrays pass it.

## Your task

`validate(schema, input)` returns `{ ok: true, value }` or `{ ok: false, errors }` where each error is `{ path, code, message }`. It never throws for bad input and never mutates `input`.

Schema node types and options:

| type | options |
|---|---|
| `string` | `minLength`, `maxLength`, `enum`, `trim` (trim before checking), `pattern` (RegExp) |
| `integer`, `number` | `min`, `max` (inclusive). `number` rejects `NaN`/`Infinity` |
| `boolean` | none |
| `array` | `items` (node), `minItems`, `maxItems` |
| `object` | `properties` (map of nodes) |

Any node: `optional: true` (may be absent or `undefined`) or `default` (used when absent; the default is not re-validated). A property is otherwise required. `null` is never accepted unless `nullable: true`.

Error codes: `required`, `type`, `min`, `max`, `minLength`, `maxLength`, `minItems`, `maxItems`, `enum`, `pattern`. Paths use dots for properties and `[i]` for array items, starting at the root (`''` for a root-level error; nested `address.zip`, `tags[1]`, `items[0].qty`).

The output `value` contains only properties listed in the schema.

## Run

```bash
npm run check -- 05.01
```

## Going deeper

[HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
