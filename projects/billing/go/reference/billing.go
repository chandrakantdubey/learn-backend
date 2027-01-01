// Package billing is a subscription billing engine: trials, renewals,
// proration, account credit and dunning.
package billing

import (
	"fmt"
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

var retryOffsets = [...]int64{1 * Day, 3 * Day, 5 * Day}

const maxAttempts = len(retryOffsets) + 1

// state is the internal record behind a Subscription.
type state struct {
	customerID        string
	planID            string
	status            string
	periodStart       int64
	periodEnd         int64
	trialEnd          *int64
	cancelAtPeriodEnd bool
	failedAttempts    int
	nextRetryAt       *int64
	canceledAt        *int64
	cancelReason      string
	dueAt             int64
	openInvoice       *Invoice
}

// Billing is the engine. Use New. Every method holds one mutex for its whole
// duration, so calls run one at a time. A Gateway must not call back into the
// same Billing.
type Billing struct {
	mu       sync.Mutex
	plans    map[string]Plan
	gateway  Gateway
	now      func() int64
	subs     map[string]*state
	order    []string // customers in first-subscription order; breaks ties
	credit   map[string]int64
	invoices map[string][]*Invoice
	seq      int
}

// New creates an engine. A nil now uses the wall clock in milliseconds.
func New(plans map[string]Plan, gateway Gateway, now func() int64) *Billing {
	if now == nil {
		now = func() int64 { return time.Now().UnixMilli() }
	}
	return &Billing{
		plans:    plans,
		gateway:  gateway,
		now:      now,
		subs:     map[string]*state{},
		credit:   map[string]int64{},
		invoices: map[string][]*Invoice{},
	}
}

func ptr(v int64) *int64 { return &v }

func (b *Billing) plan(id string) (Plan, error) {
	p, ok := b.plans[id]
	if !ok {
		return Plan{}, NewError(CodeUnknownPlan, "unknown plan "+id)
	}
	return p, nil
}

func (b *Billing) newInvoice(customerID string, lines []Line, periodStart, periodEnd, createdAt int64) *Invoice {
	b.seq++
	var total int64
	for _, l := range lines {
		total += l.AmountCents
	}
	inv := &Invoice{
		ID: fmt.Sprintf("inv_%d", b.seq), CustomerID: customerID, Status: InvoiceOpen, Lines: lines,
		TotalCents: total, PeriodStart: periodStart, PeriodEnd: periodEnd, CreatedAt: createdAt,
	}
	b.invoices[customerID] = append(b.invoices[customerID], inv)
	return inv
}

func (b *Billing) periodInvoice(customerID, planID string, periodStart, at int64) (*Invoice, error) {
	p, err := b.plan(planID)
	if err != nil {
		return nil, err
	}
	lines := []Line{{Description: planID + " subscription", AmountCents: p.PriceCents}}
	available := b.credit[customerID]
	applied := min(available, p.PriceCents)
	if applied > 0 {
		lines = append(lines, Line{Description: "Account credit", AmountCents: -applied})
		b.credit[customerID] = available - applied
	}
	return b.newInvoice(customerID, lines, periodStart, periodStart+p.PeriodMs, at), nil
}

// charge pays the invoice. A zero total is paid without calling the gateway.
func (b *Billing) charge(inv *Invoice, at int64) (ok bool, reason string) {
	if inv.TotalCents <= 0 {
		inv.Status = InvoicePaid
		inv.PaidAt = ptr(at)
		return true, ""
	}
	inv.Attempts++
	res, err := b.gateway.Charge(ChargeRequest{
		CustomerID:     inv.CustomerID,
		AmountCents:    inv.TotalCents,
		IdempotencyKey: fmt.Sprintf("%s:%d", inv.ID, inv.Attempts),
		Description:    "Invoice " + inv.ID,
	})
	if err != nil {
		res = ChargeResult{Reason: "gateway_error"}
	}
	if res.OK {
		inv.Status = InvoicePaid
		inv.PaidAt = ptr(at)
		return true, ""
	}
	if res.Reason == "" {
		return false, "declined"
	}
	return false, res.Reason
}

func cancelNow(s *state, at int64, reason string) {
	s.status = StatusCanceled
	s.canceledAt = ptr(at)
	s.cancelReason = reason
	s.nextRetryAt = nil
}

// dueTime reports when the subscription needs attention next.
func dueTime(s *state) (int64, bool) {
	switch s.status {
	case StatusTrialing:
		return *s.trialEnd, true
	case StatusActive:
		return s.periodEnd, true
	case StatusPastDue:
		return *s.nextRetryAt, true
	}
	return 0, false
}

func (b *Billing) startPeriod(s *state, at int64, events []Event) []Event {
	if s.cancelAtPeriodEnd {
		cancelNow(s, at, "requested")
		return append(events, Event{Type: EventCanceled, CustomerID: s.customerID, At: at, Reason: "requested"})
	}
	wasTrial := s.status == StatusTrialing
	inv, err := b.periodInvoice(s.customerID, s.planID, at, at)
	if err != nil {
		return events // the plan existed when the subscription was created
	}
	if ok, _ := b.charge(inv, at); ok {
		s.status = StatusActive
		s.periodStart = inv.PeriodStart
		s.periodEnd = inv.PeriodEnd
		s.failedAttempts = 0
		kind := EventRenewed
		if wasTrial {
			kind = EventTrialConverted
		}
		return append(events, Event{Type: kind, CustomerID: s.customerID, InvoiceID: inv.ID, At: at})
	}
	s.status = StatusPastDue
	s.failedAttempts = 1
	s.dueAt = at
	s.openInvoice = inv
	s.nextRetryAt = ptr(at + retryOffsets[0])
	return append(events, Event{
		Type: EventPaymentFailed, CustomerID: s.customerID, InvoiceID: inv.ID, At: at,
		Attempt: 1, NextRetryAt: ptr(*s.nextRetryAt),
	})
}

func (b *Billing) retry(s *state, at int64, events []Event) []Event {
	inv := s.openInvoice
	if ok, _ := b.charge(inv, at); ok {
		s.status = StatusActive
		s.periodStart = inv.PeriodStart
		s.periodEnd = inv.PeriodEnd
		s.failedAttempts = 0
		s.nextRetryAt = nil
		s.openInvoice = nil
		return append(events, Event{Type: EventPaymentRecovered, CustomerID: s.customerID, InvoiceID: inv.ID, At: at})
	}
	s.failedAttempts++
	if s.failedAttempts >= maxAttempts {
		events = append(events, Event{
			Type: EventPaymentFailed, CustomerID: s.customerID, InvoiceID: inv.ID, At: at, Attempt: s.failedAttempts,
		})
		inv.Status = InvoiceUncollectible
		cancelNow(s, at, "dunning_exhausted")
		return append(events, Event{
			Type: EventCanceled, CustomerID: s.customerID, InvoiceID: inv.ID, At: at, Reason: "dunning_exhausted",
		})
	}
	s.nextRetryAt = ptr(s.dueAt + retryOffsets[s.failedAttempts-1])
	return append(events, Event{
		Type: EventPaymentFailed, CustomerID: s.customerID, InvoiceID: inv.ID, At: at,
		Attempt: s.failedAttempts, NextRetryAt: ptr(*s.nextRetryAt),
	})
}

func copyPtr(p *int64) *int64 {
	if p == nil {
		return nil
	}
	return ptr(*p)
}

func (b *Billing) public(s *state) Subscription {
	return Subscription{
		CustomerID: s.customerID, PlanID: s.planID, Status: s.status, PeriodStart: s.periodStart, PeriodEnd: s.periodEnd,
		TrialEnd: copyPtr(s.trialEnd), CancelAtPeriodEnd: s.cancelAtPeriodEnd, CreditCents: b.credit[s.customerID],
		FailedAttempts: s.failedAttempts, NextRetryAt: copyPtr(s.nextRetryAt), CanceledAt: copyPtr(s.canceledAt),
		CancelReason: s.cancelReason,
	}
}

// Subscribe starts a subscription. trialDays > 0 starts a free trial.
func (b *Billing) Subscribe(customerID, planID string, trialDays int) (Subscription, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	p, err := b.plan(planID)
	if err != nil {
		return Subscription{}, err
	}
	if existing, ok := b.subs[customerID]; ok && existing.status != StatusCanceled {
		return Subscription{}, NewError(CodeAlreadySubscribed, "")
	}
	at := b.now()
	s := &state{customerID: customerID, planID: planID, status: StatusActive, periodStart: at, periodEnd: at + p.PeriodMs}
	if trialDays > 0 {
		s.status = StatusTrialing
		s.trialEnd = ptr(at + int64(trialDays)*Day)
		s.periodEnd = *s.trialEnd
	} else {
		inv, err := b.periodInvoice(customerID, planID, at, at)
		if err != nil {
			return Subscription{}, err
		}
		if ok, reason := b.charge(inv, at); !ok {
			inv.Status = InvoiceVoid
			return Subscription{}, NewError(CodePaymentFailed, "payment failed: "+reason)
		}
	}
	if _, known := b.subs[customerID]; !known {
		b.order = append(b.order, customerID)
	}
	b.subs[customerID] = s
	return b.public(s), nil
}

// RunBilling processes everything due at now() and returns the events, oldest first.
func (b *Billing) RunBilling() []Event {
	b.mu.Lock()
	defer b.mu.Unlock()
	events := []Event{}
	for guard := 0; guard < 10_000; guard++ {
		current := b.now()
		var next *state
		var nextDue int64
		for _, id := range b.order {
			s := b.subs[id]
			due, ok := dueTime(s)
			if ok && due <= current && (next == nil || due < nextDue) {
				next, nextDue = s, due
			}
		}
		if next == nil {
			break
		}
		if next.status == StatusPastDue {
			events = b.retry(next, nextDue, events)
		} else {
			events = b.startPeriod(next, nextDue, events)
		}
	}
	return events
}

// roundFraction returns round(price * remaining / length), halves rounded up,
// in integer arithmetic.
func roundFraction(price, remaining, length int64) int64 {
	if length <= 0 {
		return 0
	}
	return (2*price*remaining + length) / (2 * length)
}

// ChangePlan applies a plan change immediately.
func (b *Billing) ChangePlan(customerID, newPlanID string) (Subscription, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	s, ok := b.subs[customerID]
	if !ok || s.status == StatusCanceled {
		return Subscription{}, NewError(CodeNoSubscription, "")
	}
	if s.status != StatusActive && s.status != StatusTrialing {
		return Subscription{}, NewError(CodeInvalidState, "cannot change plan while "+s.status)
	}
	next, err := b.plan(newPlanID)
	if err != nil {
		return Subscription{}, err
	}
	if newPlanID == s.planID {
		return Subscription{}, NewError(CodeSamePlan, "")
	}
	if s.status == StatusTrialing {
		s.planID = newPlanID
		return b.public(s), nil
	}
	at := b.now()
	old, err := b.plan(s.planID)
	if err != nil {
		return Subscription{}, err
	}
	length := s.periodEnd - s.periodStart
	remaining := min(length, max(0, s.periodEnd-at))
	creditCents := roundFraction(old.PriceCents, remaining, length)
	chargeCents := roundFraction(next.PriceCents, remaining, length)
	inv := b.newInvoice(customerID, []Line{
		{Description: "Unused time on " + s.planID, AmountCents: 0 - creditCents},
		{Description: "Remaining time on " + newPlanID, AmountCents: chargeCents},
	}, s.periodStart, s.periodEnd, at)
	if ok, reason := b.charge(inv, at); !ok {
		inv.Status = InvoiceVoid
		return Subscription{}, NewError(CodePaymentFailed, "payment failed: "+reason)
	}
	if inv.TotalCents < 0 {
		b.credit[customerID] -= inv.TotalCents
	}
	s.planID = newPlanID
	return b.public(s), nil
}

// Cancel cancels at the end of the period (atPeriodEnd) or immediately.
func (b *Billing) Cancel(customerID string, atPeriodEnd bool) (Subscription, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	s, ok := b.subs[customerID]
	if !ok {
		return Subscription{}, NewError(CodeNoSubscription, "")
	}
	if s.status == StatusCanceled {
		return Subscription{}, NewError(CodeAlreadyCanceled, "")
	}
	if atPeriodEnd && s.status != StatusPastDue {
		s.cancelAtPeriodEnd = true
	} else {
		if s.openInvoice != nil {
			s.openInvoice.Status = InvoiceVoid
			s.openInvoice = nil
		}
		cancelNow(s, b.now(), "requested")
	}
	return b.public(s), nil
}

// GetSubscription returns a copy of the customer's subscription.
func (b *Billing) GetSubscription(customerID string) (Subscription, bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	s, ok := b.subs[customerID]
	if !ok {
		return Subscription{}, false
	}
	return b.public(s), true
}

// Invoices returns copies of the customer's invoices in creation order.
func (b *Billing) Invoices(customerID string) []Invoice {
	b.mu.Lock()
	defer b.mu.Unlock()
	out := make([]Invoice, 0, len(b.invoices[customerID]))
	for _, inv := range b.invoices[customerID] {
		c := *inv
		c.Lines = append([]Line(nil), inv.Lines...)
		c.PaidAt = copyPtr(inv.PaidAt)
		out = append(out, c)
	}
	return out
}
