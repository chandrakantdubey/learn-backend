# Dependency injection, fakes and compensation

Code that calls a payment API, a mailer and a clock directly cannot be tested without those services, and cannot be tested for their *failures*. Accept dependencies as small interfaces (dependency injection) and tests supply fakes: tiny in-memory objects whose behavior the test controls, including failing on demand.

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

```go
type Item struct{ SKU string; Qty int }
type Order struct{ Items []Item; AmountCents int; PaymentToken, Email string }
type Inventory interface {
	Reserve(ctx context.Context, orderID string, items []Item) (reservationID string, err error)
	Release(ctx context.Context, reservationID string) error
}
type Payments interface {
	Charge(ctx context.Context, amountCents int, token, idempotencyKey string) error
}
type Mailer interface {
	Send(ctx context.Context, to, orderID string) error
}
```

`(*Checkout).Place(ctx, order) (Receipt, error)`:

1. `orderID := c.IDs()`.
2. `reservationID, err := c.Inventory.Reserve(ctx, orderID, order.Items)`. On error return it: there is nothing to undo.
3. `c.Payments.Charge(ctx, order.AmountCents, order.PaymentToken, orderID)`. On error call `Release(ctx, reservationID)`. If the release fails, pass that error to `OnError` (when it is set) and continue. Return the **payment** error.
4. `c.Mailer.Send(ctx, order.Email, orderID)`. On error pass it to `OnError` and carry on.
5. Return `Receipt{OrderID: orderID, Status: "paid", PaidAt: c.Now()}`.

## Your task

Implement `Place` on the provided `Checkout` struct, whose fields are `Payments`, `Inventory`, `Mailer`, `Now func() time.Time`, `IDs func() string` and `OnError func(error)` (may be `nil`). The tests pass in-memory fakes, so use only the interface methods.

## Run

```bash
npm run go -- check 08.02
```

Background: [Node.js version](../../../node/08-testing/02-fakes-and-compensation/README.md), [testing, observability and operations](../../../../guides/testing-observability-operations.md).
