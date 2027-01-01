# Payments ledger

## Requirements

- Record money movement between accounts accurately and permanently.
- Integrate with an external payment provider that can fail, duplicate or delay messages.
- Support refunds, reporting and reconciliation. Balance must never be wrong or negative where not allowed.

## Principles

- **Double-entry bookkeeping**: every transaction has entries that sum to zero. Debits equal credits.
- **Append-only**: never update or delete entries. Corrections are new reversing entries.
- Amounts are integers in minor units (cents) with an explicit currency. Never floating point.
- Balance is derived from entries (or a cached projection that can be rebuilt).

## Data model

- `accounts(id, currency, type)`
- `transactions(id, idempotency_key UNIQUE, created_at, metadata)`
- `entries(id, transaction_id, account_id, amount, direction)`, with a database check that each transaction's signed amounts sum to zero (enforced in code inside the same database transaction, and verified by an audit query).
- `balances(account_id, amount, version)` as a projection updated in the same transaction, using row locks or optimistic versions to avoid lost updates ([data and transactions guide](../../guides/data-and-transactions.md), [lesson 06.06](../../tracks/node/06-databases/06-transactions)).

*Figure: every transaction is a set of entries that sum to zero. Balances are a projection of the entries and can be rebuilt from them.*

```mermaid
erDiagram
    accounts ||--o{ entries : has
    transactions ||--|{ entries : groups
    accounts ||--|| balances : projects
    accounts {
        text id PK
        text currency
        text type
    }
    transactions {
        text id PK
        text idempotency_key UK
        text status "pending, settled, failed"
        text created_at
    }
    entries {
        int id PK
        text transaction_id FK
        text account_id FK
        int amount "minor units, signed"
    }
    balances {
        text account_id PK
        int amount
        int version
    }
```

## Charging a customer

1. Client sends `POST /charges` with an `Idempotency-Key` ([lesson 05.04](../../tracks/node/05-api-design/04-idempotency)).
2. Create a `pending` transaction record keyed by that key. A repeat returns the stored result.
3. Call the provider with the same idempotency key. Timeouts are **unknown**, not failed, so retry safely or query the provider.
4. On success (response or signed webhook, [lesson 07.07](../../tracks/node/07-security/07-signed-webhooks)), post the entries and mark the transaction settled, in one database transaction.
5. On failure mark it failed. Never leave it pending forever: a reconciler job resolves old pending items.

*Figure: a charge is pending until the provider confirms it. The provider call reuses the idempotency key, and the ledger entries are written in the same transaction that marks it settled.*

```mermaid
sequenceDiagram
    participant C as Client
    participant L as Ledger service
    participant DB as Database
    participant P as Payment provider
    C->>L: POST /charges, Idempotency-Key K
    L->>DB: insert transaction K (pending)
    L->>P: charge, idempotency key K
    alt provider confirms
        P-->>L: succeeded
        L->>DB: BEGIN, insert entries, mark settled, COMMIT
        L-->>C: 201 settled
    else timeout
        L-->>C: 202 pending
        Note over L,P: reconciler queries the provider later
    end
```

## Reconciliation

Daily, compare the ledger with the provider's settlement report. Differences are flagged as missing, extra or mismatched. Fix them with adjusting entries, not edits. Alert on any non-zero difference.

## Failure modes

- Webhook arrives twice or out of order: handle idempotently using event ids and state-machine checks.
- Crash between provider call and ledger write: the pending record and reconciler recover it.
- Concurrent debits: lock the account row or use a conditional update (`WHERE balance >= amount`).

*Figure: the daily reconciliation compares the ledger with the provider's report and fixes every difference with new entries, never by editing old ones.*

```mermaid
flowchart LR
    LED[("ledger entries<br>for the day")] --> CMP["match by provider id"]
    REP["provider settlement report"] --> CMP
    CMP --> OK["matched"]
    CMP --> MISS["missing in ledger:<br>post entries"]
    CMP --> EXTRA["missing at provider:<br>investigate, reverse"]
    CMP --> AMT["amount differs:<br>adjusting entry + alert"]
    PEND["pending older than 1 h"] --> CMP
```

## Trade-offs

Strong consistency in one database is simplest and enough for most systems. Sharding by account makes transfers across shards need a saga with compensating entries. Delay that until you must.

Project: [billing](../../projects/billing/README.md).
