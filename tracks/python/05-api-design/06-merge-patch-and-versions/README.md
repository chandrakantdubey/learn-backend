# JSON Merge Patch with optimistic locking

`PATCH` should change only the fields the client sends. **JSON Merge Patch** (RFC 7396) defines this simply: objects merge recursively, `null` deletes a key, and anything else replaces the value. Two clients editing the same resource can silently overwrite each other, so pair it with a version check (`If-Match`).

## Your task

- `merge_patch(target, patch)` returns the merged result without changing its inputs.
  - If `patch` is not a dict, the result is `patch` itself (arrays and scalars replace).
  - If `patch` is a dict and `target` is not, start from `{}`.
  - For each key in `patch`: `None` removes the key from the result, otherwise the value is `merge_patch(target.get(key), value)`.
- `apply_patch(resource, patch, if_match)` where `resource` is `{"version": n, "data": {...}}`:
  - Raise `VersionConflict` if `if_match != resource["version"]`.
  - Otherwise return a new resource `{"version": n + 1, "data": merge_patch(data, patch)}`. A patch that is not a dict raises `ValueError` (the resource data must stay an object).
  - Do not change the original resource.

## Run

```bash
npm run py -- check 05.06
```

Background: [JavaScript version](../../../node/05-api-design/06-merge-patch-and-versions/README.md), [HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
