# Partial updates and optimistic concurrency

Two clients load a record, both edit, both save. Without protection the second save silently erases the first client's change (the "lost update"). Two standard tools fix this: send only what changed (`PATCH`), and make the write conditional on the version the client last saw.

<!-- diagram:05-api-design/06-merge-patch-and-versions -->
*Figure: two clients read version 3. The first PATCH wins and bumps the version to 4. The second PATCH still sends `If-Match: 3`, so it is rejected instead of silently overwriting the first change.*

```mermaid
sequenceDiagram
    participant A as Client A
    participant S as Server
    participant B as Client B
    A->>S: GET /doc
    S-->>A: version 3
    B->>S: GET /doc
    S-->>B: version 3
    A->>S: PATCH {"title": "New"}, If-Match 3
    S-->>A: 200, version 4
    B->>S: PATCH {"tags": null}, If-Match 3
    S-->>B: 412 or 409 version conflict
    Note over B: re-read version 4, merge, retry
```
<!-- /diagram:05-api-design/06-merge-patch-and-versions -->

## JSON Merge Patch (RFC 7396)

A merge patch is a JSON document shaped like the target:

- object members in the patch overwrite or recursively merge into the target;
- a member with value `null` **deletes** that member;
- anything that is not an object (including arrays) replaces the target wholesale.

```js
applyMergePatch({ a: 1, b: { c: 2, d: 3 } }, { a: null, b: { c: 9 } }); // { b: { c: 9, d: 3 } }
```

Limitation: you cannot set a value to `null`; use JSON Patch (RFC 6902) when you need that.

## Optimistic concurrency

Each record has a `version` (or ETag). The client sends the version it read (`If-Match`). The update applies only if the stored version still matches; otherwise respond `412 Precondition Failed` (or `409`) and the client re-reads and retries. No locks are held between read and write, which is why it is "optimistic".

## Your task

- `applyMergePatch(target, patch)` returns a new value and never mutates `target` or `patch`. Keys named `__proto__` in `patch` are ignored (they must not change prototypes).
- `createStore()` returns an in-memory store of `{ id, data, version }` records:
  - `create(id, data)` stores version `1`; throws `Error` with `code: 'exists'` if the id is taken.
  - `get(id)` returns a copy of the record or `undefined`.
  - `update(id, patch, expectedVersion)` applies the merge patch, increments the version, and returns the new record. Throw `Error` with `code: 'not_found'` when missing, and `code: 'version_conflict'` when `expectedVersion` differs from the stored version. If `expectedVersion` is `undefined`, throw `code: 'precondition_required'`.
  - Records returned by the store must not alias internal state: mutating a returned record must not change the store.

## Run

```bash
npm run check -- 05.06
```

## Going deeper

[HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
