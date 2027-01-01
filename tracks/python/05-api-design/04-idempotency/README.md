# Idempotency keys

Clients retry after timeouts, so a "create payment" request can arrive twice. An idempotency key lets the server run the operation once and replay the stored result for repeats.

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

## Your task

`IdempotentExecutor` with `execute(key, fingerprint, fn)`:

- First call for a key: run `fn()`, store and return its result.
- Same key and same `fingerprint` (a digest of the request body): return the stored result without calling `fn`.
- Same key, different fingerprint: raise `KeyConflict`. The client reused a key for a different request.
- If `fn` raises, store nothing, propagate the error, and let the key be used again.
- Concurrent duplicates: if the same key is executing right now in another thread, the second caller waits and then gets the same result (or the same failure and a fresh attempt). `fn` runs once. Use a lock per key; the executor itself must be thread-safe.

## Run

```bash
npm run py -- check 05.04
```

Background: [JavaScript version](../../../node/05-api-design/04-idempotency/README.md), [payments ledger design](../../../../docs/architecture/payments-ledger.md).
