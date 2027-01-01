*Figure: a transfer is one transaction. The conditional debit only succeeds when the balance covers it, and any failure before commit rolls back every write, so money is never created or lost.*

```mermaid
sequenceDiagram
    participant App
    participant DB as Database
    App->>DB: BEGIN
    App->>DB: UPDATE accounts SET balance = balance - 40 WHERE id = a AND balance >= 40
    alt 0 rows changed
        DB-->>App: insufficient funds
        App->>DB: ROLLBACK
    else 1 row changed
        App->>DB: UPDATE accounts SET balance = balance + 40 WHERE id = b
        App->>DB: INSERT INTO ledger (a, b, 40)
        App->>DB: COMMIT
        DB-->>App: both balances and the ledger row visible together
    end
```
