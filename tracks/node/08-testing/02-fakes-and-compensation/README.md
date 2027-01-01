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

`checkout(order)` with `order = { items: [{ sku, qty }], amountCents, paymentToken }`:

1. `orderId = ids.next()`.
2. `reservationId = await inventory.reserve(orderId, items)`. If it throws, rethrow; nothing to undo.
3. `await payments.charge({ amountCents, token, idempotencyKey: orderId })`. If it throws, call `inventory.release(reservationId)` (ignore a failure of the release itself but report it through `onError`) and rethrow the **original** payment error.
4. `await mailer.send(...)` with `{ to: order.email, orderId }`. If it throws, call `onError(err)` and carry on.
5. Return `{ orderId, status: 'paid', paidAt: clock.now() }`.

## Your task

Implement `createCheckout({ payments, inventory, mailer, clock, ids, onError = () => {} })`. A step must not start before the previous one finishes.

## Run

```bash
npm run check -- 08.02
```

## Going deeper

[Testing, observability and operations](../../../../guides/testing-observability-operations.md).
