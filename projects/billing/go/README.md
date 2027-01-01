# Subscription billing engine in Go

Specification: [../README.md](../README.md). The specification writes the API in JavaScript names; this page gives the Go API.

```bash
npm run project -- billing --lang go              # test your starter
npm run project -- billing --lang go --reference  # test the reference
```

Edit `starter/billing.go` (package `billing`). The types, constants and `BillingError` are provided. Implement the `Billing` methods, which currently panic with `TODO`.

## API

| Specification (JavaScript) | Go |
|---|---|
| `createBilling({ plans, gateway, now })` | `New(plans map[string]Plan, gateway Gateway, now func() int64) *Billing`. `now` returns milliseconds; `nil` means the wall clock. |
| `{ priceCents, periodMs }` | `Plan{PriceCents, PeriodMs int64}` |
| `gateway.charge(request)` | `Gateway` interface: `Charge(ChargeRequest) (ChargeResult, error)`. A non-nil error is a network failure. |
| `subscribe(customerId, planId, { trialDays })` | `Subscribe(customerID, planID string, trialDays int) (Subscription, error)` |
| `runBilling()` | `RunBilling() []Event` (never nil, never fails) |
| `changePlan(customerId, newPlanId)` | `ChangePlan(customerID, newPlanID string) (Subscription, error)` |
| `cancel(customerId, { atPeriodEnd })` | `Cancel(customerID string, atPeriodEnd bool) (Subscription, error)` |
| `getSubscription(customerId)` | `GetSubscription(customerID string) (Subscription, bool)` |
| `invoices(customerId)` | `Invoices(customerID string) []Invoice` |
| `BillingError` with `code` | `*BillingError{Code, Message}`; test with `errors.As`. Constants `CodeUnknownPlan`, `CodeAlreadySubscribed`, `CodePaymentFailed`, `CodeNoSubscription`, `CodeInvalidState`, `CodeSamePlan`, `CodeAlreadyCanceled`. `NewError(code, message)` builds one. |
| `DAY` | `Day` (`int64`, milliseconds) |

Structs (JavaScript `null` becomes a nil pointer or an empty string):

- `Subscription`: `CustomerID, PlanID, Status string`, `PeriodStart, PeriodEnd int64`, `TrialEnd *int64`, `CancelAtPeriodEnd bool`, `CreditCents int64`, `FailedAttempts int`, `NextRetryAt, CanceledAt *int64`, `CancelReason string` (empty when not canceled).
- `Invoice`: `ID, CustomerID, Status string`, `Lines []Line`, `TotalCents int64`, `Attempts int`, `PeriodStart, PeriodEnd, CreatedAt int64`, `PaidAt *int64`. `Line{Description string; AmountCents int64}`.
- `Event`: `Type, CustomerID, InvoiceID string` (empty when there is no invoice), `At int64`, `Attempt int` and `NextRetryAt *int64` (on `payment_failed`; `NextRetryAt` is nil after the last attempt), `Reason string` (on `canceled`).

Status and event names are string constants (`StatusActive`, `InvoicePaid`, `EventRenewed`, ...).

## Notes

- **Serialization.** The JavaScript version queues promises. In Go each method holds one `sync.Mutex` for its whole run, so concurrent calls run one at a time. The read methods take the same mutex, so a `Gateway` must not call back into the same `Billing`. The suite runs under `-race`.
- **Tie-breaking.** `range` over a map is random. Keep a slice of customer ids in subscription order and scan it, so two customers due at the same time are processed in a fixed order.
- **Copies.** `GetSubscription` and `Invoices` return values; copy the `Lines` slice and the `*int64` fields so callers cannot change the engine.
- **Rounding.** JavaScript uses `Math.round`, halves up. With integers, `(2*price*remaining + length) / (2*length)` gives that result without floating point (all values are non-negative).
- `min` and `max` are built in since Go 1.21.
