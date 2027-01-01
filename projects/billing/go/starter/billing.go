// Package billing is a subscription billing engine: trials, renewals,
// proration, account credit and dunning.
package billing

import (
	"sync"
	"time"
)

// Day is one day in milliseconds.
const Day int64 = 24 * 60 * 60 * 1000

// Error codes carried by BillingError.Code.
const (
	CodeUnknownPlan       = "unknown_plan"
	CodeAlreadySubscribed = "already_subscribed"
	CodePaymentFailed     = "payment_failed"
	CodeNoSubscription    = "no_subscription"
	CodeInvalidState      = "invalid_state"
	CodeSamePlan          = "same_plan"
	CodeAlreadyCanceled   = "already_canceled"
)

// BillingError is returned for every rule violation.
type BillingError struct {
	Code    string
	Message string
}

func (e *BillingError) Error() string { return e.Message }

// NewError builds a BillingError. An empty message defaults to the code.
func NewError(code, message string) *BillingError {
	if message == "" {
		message = code
	}
	return &BillingError{Code: code, Message: message}
}

// Plan is a price and a billing period length in milliseconds.
type Plan struct {
	PriceCents int64
	PeriodMs   int64
}

// ChargeRequest is what the gateway receives.
type ChargeRequest struct {
	CustomerID     string
	AmountCents    int64
	IdempotencyKey string
	Description    string
}

// ChargeResult is the gateway's answer. Reason is set when OK is false.
type ChargeResult struct {
	OK       bool
	ChargeID string
	Reason   string
}

// Gateway charges a customer. A returned error is a network failure.
type Gateway interface {
	Charge(req ChargeRequest) (ChargeResult, error)
}

// Line is one invoice line.
type Line struct {
	Description string
	AmountCents int64
}

// Invoice statuses.
const (
	InvoicePaid          = "paid"
	InvoiceOpen          = "open"
	InvoiceVoid          = "void"
	InvoiceUncollectible = "uncollectible"
)

// Invoice is one bill. PaidAt is nil until the invoice is paid.
type Invoice struct {
	ID          string
	CustomerID  string
	Status      string
	Lines       []Line
	TotalCents  int64
	Attempts    int
	PeriodStart int64
	PeriodEnd   int64
	CreatedAt   int64
	PaidAt      *int64
}

// Subscription statuses.
const (
	StatusTrialing = "trialing"
	StatusActive   = "active"
	StatusPastDue  = "past_due"
	StatusCanceled = "canceled"
)

// Subscription is a copy of a customer's subscription. Times are milliseconds;
// nil means "not set". CancelReason is empty until canceled.
type Subscription struct {
	CustomerID        string
	PlanID            string
	Status            string
	PeriodStart       int64
	PeriodEnd         int64
	TrialEnd          *int64
	CancelAtPeriodEnd bool
	CreditCents       int64
	FailedAttempts    int
	NextRetryAt       *int64
	CanceledAt        *int64
	CancelReason      string
}

// Event types returned by RunBilling.
const (
	EventTrialConverted   = "trial_converted"
	EventRenewed          = "renewed"
	EventPaymentFailed    = "payment_failed"
	EventPaymentRecovered = "payment_recovered"
	EventCanceled         = "canceled"
)

// Event describes one step taken by RunBilling. InvoiceID is empty when no
// invoice is involved. Attempt and NextRetryAt are set on payment_failed
// (NextRetryAt is nil after the last attempt). Reason is set on canceled.
type Event struct {
	Type        string
	CustomerID  string
	InvoiceID   string
	At          int64
	Attempt     int
	NextRetryAt *int64
	Reason      string
}

// Billing is the engine. Use New.
type Billing struct {
	mu      sync.Mutex
	plans   map[string]Plan
	gateway Gateway
	now     func() int64
}

// New creates an engine. A nil now uses the wall clock in milliseconds.
func New(plans map[string]Plan, gateway Gateway, now func() int64) *Billing {
	if now == nil {
		now = func() int64 { return time.Now().UnixMilli() }
	}
	return &Billing{plans: plans, gateway: gateway, now: now}
}

// Subscribe starts a subscription. trialDays > 0 starts a free trial.
func (b *Billing) Subscribe(customerID, planID string, trialDays int) (Subscription, error) {
	panic("TODO: Subscribe")
}

// RunBilling processes everything due at now() and returns the events, oldest first.
func (b *Billing) RunBilling() []Event {
	panic("TODO: RunBilling")
}

// ChangePlan applies a plan change immediately.
func (b *Billing) ChangePlan(customerID, newPlanID string) (Subscription, error) {
	panic("TODO: ChangePlan")
}

// Cancel cancels at the end of the period (atPeriodEnd) or immediately.
func (b *Billing) Cancel(customerID string, atPeriodEnd bool) (Subscription, error) {
	panic("TODO: Cancel")
}

// GetSubscription returns a copy of the customer's subscription.
func (b *Billing) GetSubscription(customerID string) (Subscription, bool) {
	panic("TODO: GetSubscription")
}

// Invoices returns copies of the customer's invoices in creation order.
func (b *Billing) Invoices(customerID string) []Invoice {
	panic("TODO: Invoices")
}
