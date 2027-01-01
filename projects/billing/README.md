# Subscription billing engine

Build the money logic of a SaaS product: subscriptions with free trials, recurring invoices, proration when a customer changes plan, account credit, and **dunning** (retrying failed payments before giving up). It is a pure state machine over an injected clock and an injected payment gateway, which is exactly how you make billing code testable. Real billing bugs cost real money, so this project is strict about integers, idempotency and what each state allows.

## Background

**Money is integers.** Amounts are whole cents. Never use floating point for currency (`0.1 + 0.2 !== 0.3`). Where a division is unavoidable (proration), round **once**, at a defined place, with `Math.round`.

*Figure: the subscription state machine. A failed renewal starts dunning: the customer stays `past_due` while the invoice is retried 1, 3 and 5 days later, and is canceled after the fourth failed attempt.*

```mermaid
stateDiagram-v2
    [*] --> Trialing: subscribe with trial
    [*] --> Active: subscribe, first charge ok
    Trialing --> Active: trial ends, charge ok
    Trialing --> PastDue: trial ends, charge fails
    Active --> Active: period ends, renewal ok
    Active --> PastDue: renewal charge fails
    PastDue --> Active: retry ok (recovered)
    PastDue --> Canceled: fourth failure (dunning exhausted)
    Trialing --> Canceled: cancel
    Active --> Canceled: cancel, or period end with cancelAtPeriodEnd
    PastDue --> Canceled: cancel
    Canceled --> [*]
    state "past_due" as PastDue
```

**Billing anchor.** A subscription's periods are back to back: if a period ends on the 14th, the next invoice covers the 14th to the 14th of the following period no matter when the payment finally succeeds. A late payment does not shift the schedule.

**Dunning.** Cards expire and banks decline. Instead of cancelling on the first failure, retry on a schedule (here **1, 3 and 5 days after the due time**), keep the customer `past_due` meanwhile, and cancel if the last retry fails. Each attempt is an independent charge.

**Idempotency.** A payment request can time out after the money moved. Every charge carries an *idempotency key* that stays the same if the same logical attempt is repeated, so the gateway can return the first result instead of charging twice. Here the key is `<invoiceId>:<attemptNumber>`; calling `runBilling()` twice for the same moment must never create a second charge for the same attempt.

**Proration.** If a customer switches plan halfway through a period they should pay for what they use. At the change, let `fraction = remaining time in period / period length`:

```text
credit = round(oldPrice * fraction)       unused time on the old plan
charge = round(newPrice * fraction)       remaining time on the new plan
total  = charge - credit
```

A positive total is charged immediately. A negative total (a downgrade) becomes **account credit**, not a refund, and is applied to the next invoice.

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- billing`).

`BillingError` (provided) has a `code`: `unknown_plan`, `already_subscribed`, `payment_failed`, `no_subscription`, `invalid_state`, `same_plan`, `already_canceled`.

`createBilling({ plans, gateway, now = Date.now })`:

- All mutating methods (`subscribe`, `runBilling`, `changePlan`, `cancel`) return promises and run **one at a time, in call order** (a promise queue), so concurrent calls cannot double-charge. `getSubscription` and `invoices` are synchronous reads.
- `plans` is `{ basic: { priceCents: 1000, periodMs: 2592000000 }, ... }`. `gateway.charge({ customerId, amountCents, idempotencyKey, description })` resolves `{ ok: true, chargeId }` or `{ ok: false, reason }`, or rejects (a network error). A rejection counts as a failed attempt with reason `gateway_error`. The gateway is never called for an amount of 0.

**`subscribe(customerId, planId, { trialDays = 0 } = {})`** returns the subscription.
- Unknown plan: `unknown_plan`. A customer with a subscription that is not `canceled`: `already_subscribed`. A canceled customer may subscribe again (a new subscription replaces the old one).
- With a trial: status `trialing`, no charge, `trialEnd = now + trialDays * 86400000`, and the first period ends there.
- Without one: create the first invoice and charge it at once. On success the subscription is `active` with `periodStart = now` and `periodEnd = now + periodMs`. On failure throw `payment_failed`, leave no subscription, and keep the invoice with status `void`.

**`runBilling()`** processes everything that is due at `now()` and returns the list of events, oldest first. Keep processing until nothing is due (a long outage means several periods may have to be billed, one invoice each, in order). Due steps:
- `trialing` and `now >= trialEnd`: if `cancelAtPeriodEnd`, cancel (`canceled`, reason `requested`). Otherwise invoice the first period (`periodStart = trialEnd`) and charge: success gives `trial_converted` and `active`; failure begins dunning.
- `active` and `now >= periodEnd`: if `cancelAtPeriodEnd`, cancel (reason `requested`, no charge). Otherwise invoice the next period (anchored at the old `periodEnd`) and charge: success gives `renewed`; failure begins dunning.
- `past_due` and `now >= nextRetryAt`: charge the open invoice again. Success: `payment_recovered`, status `active`, and the period advances as if payment had been on time. Failure: another `payment_failed`; after the **fourth** failed attempt (the initial charge plus three retries) cancel with reason `dunning_exhausted` and mark the invoice `uncollectible`.
- Event shape: `{ type, customerId, invoiceId, at }` plus `attempt` and `nextRetryAt` (a time or `null`) on `payment_failed`, and `reason` on `canceled`. `at` is the scheduled time of the step, not the wall clock.
- Retry times are `dueAt + 1 day`, `dueAt + 3 days`, `dueAt + 5 days`, where `dueAt` is when the invoice first became due.

**`changePlan(customerId, newPlanId)`** applies a plan change right away. `no_subscription` without a subscription; `invalid_state` unless the status is `active` or `trialing`; `same_plan`; `unknown_plan`. During a trial just switch plans (no invoice). While `active`, create a proration invoice with two lines, `{ description: 'Unused time on <old>', amountCents: -credit }` and `{ description: 'Remaining time on <new>', amountCents: charge }` (rounded individually, `fraction` clamped to 0-1). A positive total is charged now (a failure voids the invoice, leaves the plan unchanged and throws `payment_failed`); otherwise the invoice is `paid` immediately and a negative total is added to the customer's `creditCents`.

**`cancel(customerId, { atPeriodEnd = true } = {})`.** `no_subscription`; `already_canceled`. With `atPeriodEnd` the subscription keeps running and `cancelAtPeriodEnd` becomes true; the cancellation happens in `runBilling`. Otherwise (or when `past_due`, where there is no period to wait for) cancel now with reason `requested` and void any open invoice.

**Account credit.** When an invoice is created for a renewal or a first charge, apply `min(creditCents, subtotal)` as a line `{ description: 'Account credit', amountCents: -applied }` and reduce the balance. The invoice total is the sum of its lines. A total of 0 is marked `paid` without calling the gateway.

**Reads.**
- `getSubscription(customerId)` returns `undefined` or `{ customerId, planId, status, periodStart, periodEnd, trialEnd, cancelAtPeriodEnd, creditCents, failedAttempts, nextRetryAt, canceledAt, cancelReason }` (times in milliseconds or `null`).
- `invoices(customerId)` returns invoices in creation order: `{ id, customerId, status, lines, totalCents, attempts, periodStart, periodEnd, createdAt, paidAt }` with ids `inv_1`, `inv_2`, ... (global counter) and status `paid`, `open`, `void` or `uncollectible`. `attempts` counts charge attempts made (a zero-total invoice has 0).

*Figure: a plan change in the middle of a period creates one proration invoice: a credit for the unused time on the old plan and a charge for the remaining time on the new one.*

```mermaid
flowchart LR
    CH["change plan on day 10 of 30"] --> CR["line 1: unused time on old plan<br>- old price x 20/30"]
    CH --> DB["line 2: remaining time on new plan<br>+ new price x 20/30"]
    CR --> T{"total"}
    DB --> T
    T -- "> 0" --> PAY["charge now"]
    T -- "<= 0" --> CRED["invoice paid,<br>negative total becomes account credit"]
```

## Tips

- Keep the subscription and invoices in plain objects in `Map`s. Return copies from the read methods.
- Write one `invoiceAndCharge(sub, dueAt)` function used by subscribe, renewals, trial conversion and plan changes, and one `fail(sub, invoice, dueAt)` for dunning.
- The loop in `runBilling` is "find the next due step; apply it; repeat". Compute the due time of a subscription from its status, then pick the earliest across customers so events come out in time order.
- Beware negative zero: `-Math.round(0)` is `-0`, which `assert.deepEqual` treats as different from `0`. Write `0 - credit` instead of `-credit`.
- Assert invariants in tests: every amount is an integer, no charge is for 0 or less, no two charges share an idempotency key.

## Stretch goals

Seat-based and metered (usage) pricing, annual plans, coupons, tax lines, refunds and credit notes, pausing a subscription, a customer-facing invoice PDF, webhook events for your own consumers (signed, with the outbox pattern from lesson 09.05), reconciling against the gateway's own records, multi-currency.
