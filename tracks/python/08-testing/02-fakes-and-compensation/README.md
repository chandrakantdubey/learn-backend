# Dependency injection, fakes and compensation

Code that calls a payment API, a mailer and a clock directly cannot be tested without those services, and cannot be tested for their *failures*. Pass dependencies in as arguments (dependency injection) and tests supply fakes: tiny in-memory objects whose behavior the test controls, including failing on demand.

<!-- diagram:08-testing/02-fakes-and-compensation -->
*Figure: checkout touches three systems, so it cannot use one database transaction. When the payment fails after stock was reserved, the compensation step releases the reservation. A failed receipt email is reported but undoes nothing.*

```mermaid
sequenceDiagram
    participant C as Checkout
    participant I as Inventory (fake)
    participant P as Payments (fake)
    participant M as Mailer (fake)
    C->>I: reserve(order_id, items)
    I-->>C: reservation_id
    C->>P: charge(amount, token, idempotency_key = order_id)
    alt payment fails
        P-->>C: error
        C->>I: release(reservation_id)
        C-->>C: raise the payment error
    else payment succeeds
        C->>M: send(receipt)
        alt mail fails
            M-->>C: error, passed to on_error, still paid
        end
        C-->>C: paid receipt
    end
```
<!-- /diagram:08-testing/02-fakes-and-compensation -->

## Concepts

- Inject everything non-deterministic or external: network clients, clock, id generator, randomness.
- A **fake** has working simple behavior (an in-memory inventory). A **stub** returns canned answers. A **spy** records calls. Prefer fakes and assert on outcomes over asserting on call sequences.
- A workflow that touches several systems cannot use one database transaction. If step 3 fails after step 1 succeeded, run a **compensation** that undoes step 1 (release the reservation). This is the saga pattern.
- Not every step is critical. A failed receipt email must not undo a successful payment; report it and move on.
- Pass an idempotency key to the payment call (here the order id) so a retried charge cannot double-bill.

## Workflow

`checkout(order)` with `order = {"items": [{"sku", "qty"}], "amount_cents", "payment_token", "email"}`:

1. `order_id = ids.next()`.
2. `reservation_id = inventory.reserve(order_id, order["items"])`. If it raises, let it propagate. Nothing to undo.
3. `payments.charge(amount_cents=..., token=..., idempotency_key=order_id)`. If it raises, call `inventory.release(reservation_id)`. If the release itself fails, pass that exception to `on_error` and continue. Then re-raise the **original** payment error.
4. `mailer.send(to=order["email"], order_id=order_id)`. If it raises, pass the exception to `on_error` and carry on.
5. Return `{"order_id": order_id, "status": "paid", "paid_at": clock.now()}`.

## Your task

Implement `Checkout(payments, inventory, mailer, clock, ids, on_error=None)` with a `checkout(order)` method (`on_error` defaults to doing nothing). Tests pass in-memory fakes, so your code must only use the methods above.

## Run

```bash
npm run py -- check 08.02
```

Background: [Node.js version](../../../node/08-testing/02-fakes-and-compensation/README.md), [testing, observability and operations](../../../../guides/testing-observability-operations.md).
