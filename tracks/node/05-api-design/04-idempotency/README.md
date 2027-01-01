# Idempotency keys

A client sends `POST /payments`, the connection drops, and the client cannot tell whether the charge happened. Retrying risks charging twice; not retrying risks losing the order. The fix is an idempotency key: the client generates a unique `Idempotency-Key` per logical operation and reuses it on every retry. The server executes the operation once and replays the stored result.

<!-- diagram:05-api-design/04-idempotency -->
*Figure: the first request with a key runs the operation and stores the result. A retry with the same key and body replays the stored result. The same key with a different body is a conflict.*

```mermaid
flowchart TD
    A["POST with Idempotency-Key K<br>and body fingerprint F"] --> B{"Result stored<br>for K?"}
    B -- "no" --> C["Lock K, run the operation"]
    C --> D{"Succeeded?"}
    D -- "yes" --> E["Store K, F, result<br>return result"]
    D -- "no" --> F2["Store nothing<br>K can be retried"]
    B -- "yes" --> G{"Stored fingerprint<br>equals F?"}
    G -- "yes" --> H["Replay stored result<br>operation does not run again"]
    G -- "no" --> I["409 conflict:<br>key reused for another request"]
```
<!-- /diagram:05-api-design/04-idempotency -->

## Rules

1. Same key, same request, finished: return the stored response without executing again.
2. Same key, same request, still running: wait for the first execution and return its result. Do not start a second one.
3. Same key, *different* request: client bug. Reject (`422`), do not replay. The request fingerprint (hash of method, path and canonical body) detects this.
4. The operation failed: release the key so a retry can execute. Store only completed results.
5. Keys expire after a TTL (commonly 24h), otherwise the store grows forever.
6. Scope keys per caller, otherwise one user can read another's stored response. (Here the key you pass in is already scoped by the caller.)

## Your task

- `requestFingerprint({ method, path, body })` returns a hex SHA-256 over `method.toUpperCase()`, `path` and the body serialized with sorted keys. Equal bodies with different key order produce equal fingerprints.
- `IdempotencyConflictError` (provided): `status 422`, `code 'idempotency_key_reuse'`.
- `createIdempotencyStore({ ttlMs = 86400000, now = Date.now })` with `run(key, fingerprint, fn)`, returning `{ replayed: boolean, value }`:
  - first execution: `replayed: false`
  - completed repeat or concurrent duplicate: `replayed: true`, `fn` not called again, same `value`
  - same key with a different fingerprint: reject with `IdempotencyConflictError` (also while the first is in flight)
  - `fn` rejects: all waiting duplicates reject with that error, and the key is released
  - entries older than `ttlMs` (measured from completion) are treated as absent
- `size` getter: number of stored entries (completed plus in flight).

## Run

```bash
npm run check -- 05.04
```

## Going deeper

[HTTP and API contracts](../../../../guides/http-and-api-contracts.md).
