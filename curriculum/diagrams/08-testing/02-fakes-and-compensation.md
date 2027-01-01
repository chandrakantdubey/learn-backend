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
