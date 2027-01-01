# Subscription billing engine in Python

Specification: [../README.md](../README.md). The specification writes the API in JavaScript names; this page gives the Python API.

```bash
npm run project -- billing --lang python              # test your starter
npm run project -- billing --lang python --reference  # test the reference
```

Edit `starter/billing.py`. The types, constants and `BillingError` are provided. Implement the `Billing` methods, which currently raise `NotImplementedError`.

## API

| Specification (JavaScript) | Python |
|---|---|
| `createBilling({ plans, gateway, now })` | `Billing(plans, gateway, now=None)`. `now` returns milliseconds; the default is the wall clock. |
| `plans = { basic: { priceCents, periodMs } }` | `dict[str, Plan]` with `Plan(price_cents, period_ms)` |
| `gateway.charge({ customerId, amountCents, idempotencyKey, description })` | `gateway.charge(ChargeRequest(customer_id, amount_cents, idempotency_key, description))` returns `ChargeResult(ok, charge_id="", reason="")`, or raises any exception for a network error |
| `subscribe(customerId, planId, { trialDays })` | `subscribe(customer_id, plan_id, trial_days=0) -> Subscription` |
| `runBilling()` | `run_billing() -> list[Event]` |
| `changePlan(customerId, newPlanId)` | `change_plan(customer_id, new_plan_id) -> Subscription` |
| `cancel(customerId, { atPeriodEnd })` | `cancel(customer_id, at_period_end=True) -> Subscription` |
| `getSubscription(customerId)` | `get_subscription(customer_id) -> Subscription \| None` |
| `invoices(customerId)` | `invoices(customer_id) -> list[Invoice]` |
| `BillingError` with `code` | `BillingError(code, message=None)` with `.code` |
| `DAY` | `DAY` (milliseconds) |

Error codes are plain strings, also exported as constants: `UNKNOWN_PLAN`, `ALREADY_SUBSCRIBED`, `PAYMENT_FAILED`, `NO_SUBSCRIPTION`, `INVALID_STATE`, `SAME_PLAN`, `ALREADY_CANCELED`.

Dataclasses (fields are snake_case versions of the JavaScript names, `null` becomes `None`):

- `Subscription(customer_id, plan_id, status, period_start, period_end, trial_end, cancel_at_period_end, credit_cents, failed_attempts, next_retry_at, canceled_at, cancel_reason)`
- `Invoice(id, customer_id, status, lines, total_cents, attempts, period_start, period_end, created_at, paid_at)` with `Line(description, amount_cents)`
- `Event(type, customer_id, invoice_id, at, attempt=None, next_retry_at=None, reason=None)`. `invoice_id` is `None` for a cancellation at period end. `attempt` and `next_retry_at` are set on `payment_failed` (`next_retry_at` is `None` after the last attempt). `reason` is set on `canceled`.

## Notes

- **Serialization.** The JavaScript version queues promises. In Python the mutating methods take one `threading.RLock` for their whole run, so concurrent calls from several threads run one at a time. The read methods take the same lock. The test calls `run_billing` from three threads at once and expects exactly one charge.
- **The gateway is synchronous.** `charge` blocks. An exception of any type counts as a failed attempt with reason `gateway_error`.
- **Copies.** `get_subscription` and `invoices` return new objects; changing them must not change the engine. `copy.deepcopy` works for invoices.
- **Rounding.** JavaScript uses `Math.round`, which rounds halves up. Python's `round` rounds halves to even, so do not use it. With integers, `(2 * price * remaining + length) // (2 * length)` is `round(price * remaining / length)` with halves up and no floating point.
- **Tie-breaking.** When two customers are due at the same time, process the one that subscribed first. A `dict` keeps insertion order.
- Use only the standard library (`dataclasses`, `threading`, `copy`).
