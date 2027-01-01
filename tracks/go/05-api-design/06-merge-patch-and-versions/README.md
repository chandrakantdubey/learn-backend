# JSON Merge Patch with optimistic locking

`PATCH` should change only the fields the client sends. **JSON Merge Patch** (RFC 7396) defines this simply: objects merge recursively, `null` deletes a key, and anything else replaces the value. Two clients editing the same resource can silently overwrite each other, so pair it with a version check (`If-Match`).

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

## Your task

Values are what `encoding/json` produces for `any`: `map[string]any`, `[]any`, `string`, `float64`, `bool`, `nil`. Tests also use `int`, so treat everything that is not a `map[string]any` as a plain value.

- `MergePatch(target, patch any) any` returns the merged result without changing its inputs.
  - If `patch` is not a `map[string]any`, the result is `patch`.
  - If `patch` is a map and `target` is not, start from an empty map.
  - For each key in `patch`: `nil` removes the key from the result, otherwise the value is `MergePatch(result[key], value)`.
  - The result must not share maps with the inputs (copy as you go), so mutating it never changes `target` or `patch`.
- `ApplyPatch(res Resource, patch any, ifMatch int) (Resource, error)` with `Resource{Version int; Data map[string]any}`:
  - `ErrNotObject` if `patch` is not a `map[string]any`.
  - `ErrVersionConflict` if `ifMatch != res.Version`.
  - Otherwise return `Resource{Version: res.Version + 1, Data: merged}`. Do not change `res`.

## Run

```bash
npm run go -- check 05.06
```

Background: [JavaScript version](../../../node/05-api-design/06-merge-patch-and-versions/README.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
