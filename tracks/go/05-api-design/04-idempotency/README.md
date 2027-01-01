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

`Executor` with `Execute(key, fingerprint string, fn func() (any, error)) (any, error)`:

- First call for a key: run `fn`, store the result and return it.
- Same key and same `fingerprint` (a digest of the request body): return the stored result without calling `fn`.
- Same key, different fingerprint: return `ErrKeyConflict`.
- If `fn` returns an error, store nothing, return the error, and leave the key usable again.
- Concurrent duplicates: while one goroutine is executing a key, others with that key wait, then see the stored result. `fn` runs once. Different keys must not block each other. The executor must be safe for concurrent use.

## Run

```bash
npm run go -- check 05.04
```

Background: [idempotency in JavaScript](../../../node/05-api-design/04-idempotency/README.md), [payments ledger design](../../../../docs/architecture/payments-ledger.md).
