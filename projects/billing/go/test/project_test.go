package billing

import (
	"errors"
	"fmt"
	"reflect"
	"sort"
	"sync"
	"testing"
)

const (
	day    int64 = 24 * 60 * 60 * 1000
	period int64 = 30 * day
	start  int64 = 1_704_067_200_000 // 2024-01-01T00:00:00Z
)

func plans() map[string]Plan {
	return map[string]Plan{"basic": {1000, period}, "pro": {3000, period}}
}

func p(v int64) *int64 { return &v }

// fakeGateway consumes one scripted step per charge: "ok", "decline" or "error".
// After the script runs out every charge succeeds.
type fakeGateway struct {
	mu     sync.Mutex
	script []string
	calls  []ChargeRequest
}

func (g *fakeGateway) Charge(req ChargeRequest) (ChargeResult, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.calls = append(g.calls, req)
	step := "ok"
	if len(g.script) > 0 {
		step, g.script = g.script[0], g.script[1:]
	}
	switch step {
	case "error":
		return ChargeResult{}, errors.New("gateway timeout")
	case "decline":
		return ChargeResult{Reason: "card_declined"}, nil
	}
	return ChargeResult{OK: true, ChargeID: fmt.Sprintf("ch_%d", len(g.calls))}, nil
}

func (g *fakeGateway) snapshot() []ChargeRequest {
	g.mu.Lock()
	defer g.mu.Unlock()
	return append([]ChargeRequest(nil), g.calls...)
}

type harness struct {
	t *testing.T
	b *Billing
	g *fakeGateway
	n int64
}

func setup(t *testing.T, script ...string) *harness {
	return setupPlans(t, plans(), script...)
}

func setupPlans(t *testing.T, pl map[string]Plan, script ...string) *harness {
	h := &harness{t: t, g: &fakeGateway{script: script}, n: start}
	h.b = New(pl, h.g, func() int64 { return h.n })
	return h
}

func (h *harness) at(ms int64)            { h.n = start + ms }
func (h *harness) calls() []ChargeRequest { return h.g.snapshot() }

func (h *harness) subscribe(id, plan string, trialDays int) Subscription {
	h.t.Helper()
	s, err := h.b.Subscribe(id, plan, trialDays)
	if err != nil {
		h.t.Fatalf("Subscribe(%s,%s): %v", id, plan, err)
	}
	return s
}

func (h *harness) change(id, plan string) Subscription {
	h.t.Helper()
	s, err := h.b.ChangePlan(id, plan)
	if err != nil {
		h.t.Fatalf("ChangePlan(%s,%s): %v", id, plan, err)
	}
	return s
}

func (h *harness) cancel(id string, atPeriodEnd bool) Subscription {
	h.t.Helper()
	s, err := h.b.Cancel(id, atPeriodEnd)
	if err != nil {
		h.t.Fatalf("Cancel(%s): %v", id, err)
	}
	return s
}

func (h *harness) sub(id string) Subscription {
	h.t.Helper()
	s, ok := h.b.GetSubscription(id)
	if !ok {
		h.t.Fatalf("no subscription for %s", id)
	}
	return s
}

func (h *harness) invoices(id string) []Invoice { return h.b.Invoices(id) }

func wantCode(t *testing.T, err error, code string) {
	t.Helper()
	var be *BillingError
	if !errors.As(err, &be) || be.Code != code {
		t.Fatalf("want BillingError %q, got %v", code, err)
	}
}

func eq(t *testing.T, got, want any, msg ...any) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%v\n got: %+v\nwant: %+v", msg, got, want)
	}
}

func types(events []Event) []string {
	out := []string{}
	for _, e := range events {
		out = append(out, e.Type)
	}
	return out
}

func amounts(lines []Line) []int64 {
	out := []int64{}
	for _, l := range lines {
		out = append(out, l.AmountCents)
	}
	return out
}

// ------------------------------------------------------------------ subscribing

func TestSubscribeWithoutTrialChargesImmediately(t *testing.T) {
	defer guard(t)
	h := setup(t)
	sub := h.subscribe("c1", "basic", 0)
	eq(t, sub, Subscription{
		CustomerID: "c1", PlanID: "basic", Status: "active", PeriodStart: start, PeriodEnd: start + period,
	})
	calls := h.calls()
	if len(calls) != 1 {
		t.Fatalf("calls = %d", len(calls))
	}
	eq(t, [3]any{calls[0].CustomerID, calls[0].AmountCents, calls[0].IdempotencyKey}, [3]any{"c1", int64(1000), "inv_1:1"})
	if calls[0].Description == "" {
		t.Fatal("description must be a non-empty string")
	}
	invs := h.invoices("c1")
	eq(t, invs, []Invoice{{
		ID: "inv_1", CustomerID: "c1", Status: "paid", Lines: []Line{{"basic subscription", 1000}}, TotalCents: 1000,
		Attempts: 1, PeriodStart: start, PeriodEnd: start + period, CreatedAt: start, PaidAt: p(start),
	}})
	eq(t, h.sub("c1"), sub)
}

func TestSubscribeValidation(t *testing.T) {
	defer guard(t)
	h := setup(t)
	_, err := h.b.Subscribe("c1", "platinum", 0)
	wantCode(t, err, "unknown_plan")
	h.subscribe("c1", "basic", 0)
	_, err = h.b.Subscribe("c1", "pro", 0)
	wantCode(t, err, "already_subscribed")
	if _, ok := h.b.GetSubscription("nobody"); ok {
		t.Fatal("unknown customer must have no subscription")
	}
	eq(t, len(h.invoices("nobody")), 0)
}

func TestDeclinedFirstPaymentCreatesNoSubscriptionAndKeepsVoidInvoice(t *testing.T) {
	defer guard(t)
	h := setup(t, "decline")
	_, err := h.b.Subscribe("c1", "basic", 0)
	wantCode(t, err, "payment_failed")
	if _, ok := h.b.GetSubscription("c1"); ok {
		t.Fatal("no subscription expected")
	}
	invs := h.invoices("c1")
	if len(invs) != 1 || invs[0].Status != "void" || invs[0].Attempts != 1 {
		t.Fatalf("invoices = %+v", invs)
	}
	h.subscribe("c1", "basic", 0)
	eq(t, h.sub("c1").Status, "active")
}

func TestFreeTrialDoesNotChargeUntilItEnds(t *testing.T) {
	defer guard(t)
	h := setup(t)
	sub := h.subscribe("c1", "basic", 14)
	eq(t, []any{sub.Status, sub.TrialEnd, sub.PeriodEnd}, []any{"trialing", p(start + 14*day), start + 14*day})
	eq(t, len(h.calls()), 0)
	eq(t, len(h.invoices("c1")), 0)
	h.at(14*day - 1)
	eq(t, len(h.b.RunBilling()), 0)
	eq(t, len(h.calls()), 0)

	h.at(14 * day)
	events := h.b.RunBilling()
	eq(t, events, []Event{{Type: "trial_converted", CustomerID: "c1", InvoiceID: "inv_1", At: start + 14*day}})
	c := h.sub("c1")
	eq(t, []any{c.Status, c.PeriodStart, c.PeriodEnd, c.TrialEnd},
		[]any{"active", start + 14*day, start + 44*day, p(start + 14*day)})
	eq(t, len(h.calls()), 1)
}

func TestFailedChargeWhenTrialEndsStartsDunning(t *testing.T) {
	defer guard(t)
	h := setup(t, "decline")
	h.subscribe("c1", "basic", 7)
	h.at(7 * day)
	events := h.b.RunBilling()
	eq(t, events, []Event{{
		Type: "payment_failed", CustomerID: "c1", InvoiceID: "inv_1", At: start + 7*day, Attempt: 1, NextRetryAt: p(start + 8*day),
	}})
	eq(t, h.sub("c1").Status, "past_due")
}

// ------------------------------------------------------------------ renewals

func TestRenewalsAreAnchoredAndChargedOnce(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "basic", 0)
	h.at(period - 1)
	eq(t, len(h.b.RunBilling()), 0)
	h.at(period + 5*60*1000)
	events := h.b.RunBilling()
	eq(t, events, []Event{{Type: "renewed", CustomerID: "c1", InvoiceID: "inv_2", At: start + period}})
	sub := h.sub("c1")
	eq(t, []int64{sub.PeriodStart, sub.PeriodEnd}, []int64{start + period, start + 2*period})
	eq(t, len(h.calls()), 2)
	eq(t, len(h.b.RunBilling()), 0, "a second run for the same moment does nothing")
	eq(t, len(h.calls()), 2)
	eq(t, h.calls()[1].IdempotencyKey, "inv_2:1")
}

func TestConcurrentRunBillingCannotDoubleCharge(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "basic", 0)
	h.at(period)
	lens := make([]int, 3)
	var wg sync.WaitGroup
	for i := range lens {
		wg.Add(1)
		go func() {
			defer wg.Done()
			lens[i] = len(h.b.RunBilling())
		}()
	}
	wg.Wait()
	eq(t, len(h.calls()), 2)
	sort.Ints(lens)
	eq(t, lens, []int{0, 0, 1})
}

func TestLongOutageInvoicesEveryMissedPeriodInOrder(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "basic", 0)
	h.at(3*period + day)
	events := h.b.RunBilling()
	got := [][2]any{}
	for _, e := range events {
		got = append(got, [2]any{e.Type, e.At - start})
	}
	eq(t, got, [][2]any{{"renewed", period}, {"renewed", 2 * period}, {"renewed", 3 * period}})
	eq(t, len(h.calls()), 4)
	eq(t, h.sub("c1").PeriodEnd, start+4*period)
	ids := []string{}
	for _, inv := range h.invoices("c1") {
		ids = append(ids, inv.ID)
	}
	eq(t, ids, []string{"inv_1", "inv_2", "inv_3", "inv_4"})
}

func TestEventsFromSeveralCustomersComeOutInTimeOrder(t *testing.T) {
	defer guard(t)
	h := setupPlans(t, map[string]Plan{"fast": {100, 10 * day}, "slow": {200, 25 * day}})
	h.subscribe("slow-customer", "slow", 0)
	h.subscribe("fast-customer", "fast", 0)
	h.at(30 * day)
	events := h.b.RunBilling()
	got := [][2]any{}
	for _, e := range events {
		got = append(got, [2]any{e.CustomerID, e.At - start})
	}
	eq(t, got, [][2]any{
		{"fast-customer", 10 * day}, {"fast-customer", 20 * day}, {"slow-customer", 25 * day}, {"fast-customer", 30 * day},
	})
}

// ------------------------------------------------------------------ dunning

func TestDunningRetriesThenCancels(t *testing.T) {
	defer guard(t)
	h := setup(t, "ok", "decline", "decline", "decline", "decline")
	h.subscribe("c1", "basic", 0)

	h.at(period + 4*3600*1000)
	events := h.b.RunBilling()
	eq(t, events, []Event{{
		Type: "payment_failed", CustomerID: "c1", InvoiceID: "inv_2", At: start + period, Attempt: 1, NextRetryAt: p(start + period + day),
	}})
	sub := h.sub("c1")
	eq(t, []any{sub.Status, sub.FailedAttempts, sub.NextRetryAt, sub.PeriodEnd},
		[]any{"past_due", 1, p(start + period + day), start + period})
	eq(t, h.invoices("c1")[1].Status, "open")

	h.at(period + day - 1)
	eq(t, len(h.b.RunBilling()), 0)
	h.at(period + day)
	events = h.b.RunBilling()
	eq(t, events, []Event{{
		Type: "payment_failed", CustomerID: "c1", InvoiceID: "inv_2", At: start + period + day, Attempt: 2, NextRetryAt: p(start + period + 3*day),
	}})

	h.at(period + 3*day)
	events = h.b.RunBilling()
	if len(events) != 1 {
		t.Fatalf("events = %+v", events)
	}
	eq(t, []any{events[0].Type, events[0].Attempt, events[0].NextRetryAt},
		[]any{"payment_failed", 3, p(start + period + 5*day)})

	h.at(period + 5*day)
	events = h.b.RunBilling()
	eq(t, types(events), []string{"payment_failed", "canceled"})
	eq(t, []any{events[0].Attempt, events[0].NextRetryAt, events[1].Reason}, []any{4, (*int64)(nil), "dunning_exhausted"})
	sub = h.sub("c1")
	eq(t, []any{sub.Status, sub.CancelReason, sub.CanceledAt, sub.NextRetryAt},
		[]any{"canceled", "dunning_exhausted", p(start + period + 5*day), (*int64)(nil)})
	inv := h.invoices("c1")[1]
	eq(t, []any{inv.Status, inv.Attempts}, []any{"uncollectible", 4})
	keys := []string{}
	for _, c := range h.calls()[1:] {
		keys = append(keys, c.IdempotencyKey)
	}
	eq(t, keys, []string{"inv_2:1", "inv_2:2", "inv_2:3", "inv_2:4"})

	h.at(10 * period)
	eq(t, len(h.b.RunBilling()), 0, "canceled subscriptions are never billed")
	eq(t, len(h.calls()), 5)
}

func TestDunningRecoveryKeepsTheBillingAnchor(t *testing.T) {
	defer guard(t)
	h := setup(t, "ok", "decline", "decline", "ok")
	h.subscribe("c1", "basic", 0)
	h.at(period)
	h.b.RunBilling()
	h.at(period + 3*day)
	events := h.b.RunBilling()
	eq(t, types(events), []string{"payment_failed", "payment_recovered"})
	eq(t, events[len(events)-1].At, start+period+3*day)
	sub := h.sub("c1")
	eq(t, []any{sub.Status, sub.FailedAttempts, sub.NextRetryAt, sub.PeriodStart, sub.PeriodEnd},
		[]any{"active", 0, (*int64)(nil), start + period, start + 2*period})
	inv := h.invoices("c1")[1]
	eq(t, []any{inv.Status, inv.Attempts, inv.PaidAt}, []any{"paid", 3, p(start + period + 3*day)})

	h.at(2 * period)
	eq(t, types(h.b.RunBilling()), []string{"renewed"})
}

func TestGatewayErrorCountsAsFailedAttempt(t *testing.T) {
	defer guard(t)
	h := setup(t, "ok", "error")
	h.subscribe("c1", "basic", 0)
	h.at(period)
	eq(t, types(h.b.RunBilling()), []string{"payment_failed"})
	eq(t, h.sub("c1").Status, "past_due")
}

func TestEveryChargeHasDistinctKeyAndPositiveAmount(t *testing.T) {
	defer guard(t)
	h := setup(t, "ok", "decline", "decline", "ok", "ok", "decline")
	h.subscribe("a", "basic", 0)
	h.subscribe("b", "pro", 3)
	for d := int64(1); d <= 120; d++ {
		h.at(d * day)
		h.b.RunBilling()
	}
	_, _ = h.b.ChangePlan("a", "pro")
	seen := map[string]bool{}
	for _, c := range h.calls() {
		if seen[c.IdempotencyKey] {
			t.Fatalf("duplicate key %s", c.IdempotencyKey)
		}
		seen[c.IdempotencyKey] = true
		if c.AmountCents <= 0 {
			t.Fatalf("bad amount %d", c.AmountCents)
		}
	}
}

// ------------------------------------------------------------------ cancellation

func TestCancelAtPeriodEnd(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "basic", 0)
	h.at(10 * day)
	sub := h.cancel("c1", true)
	eq(t, []any{sub.Status, sub.CancelAtPeriodEnd}, []any{"active", true})
	h.at(period - 1)
	eq(t, len(h.b.RunBilling()), 0)
	h.at(period)
	events := h.b.RunBilling()
	eq(t, events, []Event{{Type: "canceled", CustomerID: "c1", At: start + period, Reason: "requested"}})
	eq(t, len(h.calls()), 1, "no renewal charge")
	done := h.sub("c1")
	eq(t, []any{done.Status, done.CanceledAt, done.CancelReason}, []any{"canceled", p(start + period), "requested"})
	_, err := h.b.Cancel("c1", true)
	wantCode(t, err, "already_canceled")
}

func TestCancelImmediately(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "basic", 0)
	h.at(5 * day)
	sub := h.cancel("c1", false)
	eq(t, []any{sub.Status, sub.CanceledAt, sub.CancelReason}, []any{"canceled", p(start + 5*day), "requested"})
	h.at(5 * period)
	eq(t, len(h.b.RunBilling()), 0)
	eq(t, len(h.calls()), 1)
	_, err := h.b.Cancel("nobody", true)
	wantCode(t, err, "no_subscription")
}

func TestCancelDuringTrialChargesNothing(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "basic", 7)
	h.cancel("c1", true)
	h.at(7 * day)
	eq(t, types(h.b.RunBilling()), []string{"canceled"})
	eq(t, len(h.calls()), 0)
	eq(t, len(h.invoices("c1")), 0)
}

func TestCancelPastDueEndsNowAndVoidsOpenInvoice(t *testing.T) {
	defer guard(t)
	h := setup(t, "ok", "decline")
	h.subscribe("c1", "basic", 0)
	h.at(period)
	h.b.RunBilling()
	sub := h.cancel("c1", true)
	eq(t, []any{sub.Status, sub.CancelReason}, []any{"canceled", "requested"})
	eq(t, h.invoices("c1")[1].Status, "void")
	h.at(period + 10*day)
	eq(t, len(h.b.RunBilling()), 0)
}

func TestCanceledCustomerCanSubscribeAgain(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "basic", 0)
	h.cancel("c1", false)
	h.at(2 * day)
	sub := h.subscribe("c1", "pro", 0)
	eq(t, []any{sub.Status, sub.PlanID, sub.PeriodStart}, []any{"active", "pro", start + 2*day})
	eq(t, sub.CancelAtPeriodEnd, false)
}

// ------------------------------------------------------------------ plan changes

func TestUpgradeMidPeriod(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "basic", 0)
	h.at(15 * day)
	sub := h.change("c1", "pro")
	eq(t, sub.PlanID, "pro")
	eq(t, len(h.calls()), 2)
	eq(t, h.calls()[1].AmountCents, int64(1000))
	inv := h.invoices("c1")[1]
	eq(t, inv.Lines, []Line{{"Unused time on basic", -500}, {"Remaining time on pro", 1500}})
	eq(t, []any{inv.TotalCents, inv.Status, inv.PeriodStart, inv.PeriodEnd}, []any{int64(1000), "paid", start, start + period})
	eq(t, []int64{sub.PeriodStart, sub.PeriodEnd}, []int64{start, start + period}, "the period does not change")
	h.at(period)
	h.b.RunBilling()
	eq(t, h.calls()[2].AmountCents, int64(3000))
}

func TestProrationRoundsEachLineOnce(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "basic", 0)
	h.at(20 * day) // one third of the period remains
	h.change("c1", "pro")
	inv := h.invoices("c1")[1]
	eq(t, amounts(inv.Lines), []int64{-333, 1000})
	eq(t, inv.TotalCents, int64(667))
	eq(t, h.calls()[1].AmountCents, int64(667))
}

func TestUpgradeAtVeryStartAndVeryEndOfPeriod(t *testing.T) {
	defer guard(t)
	a := setup(t)
	a.subscribe("c1", "basic", 0)
	a.change("c1", "pro")
	eq(t, amounts(a.invoices("c1")[1].Lines), []int64{-1000, 3000})

	z := setup(t)
	z.subscribe("c1", "basic", 0)
	z.at(period)
	z.change("c1", "pro")
	eq(t, amounts(z.invoices("c1")[1].Lines), []int64{0, 0})
	eq(t, len(z.calls()), 1, "a zero total never reaches the gateway")
}

func TestDowngradeBecomesAccountCredit(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "pro", 0)
	h.at(15 * day)
	sub := h.change("c1", "basic")
	eq(t, len(h.calls()), 1, "no refund and no charge")
	eq(t, sub.CreditCents, int64(1000))
	inv := h.invoices("c1")[1]
	eq(t, []any{amounts(inv.Lines), inv.TotalCents, inv.Status, inv.Attempts},
		[]any{[]int64{-1500, 500}, int64(-1000), "paid", 0})

	h.at(period)
	events := h.b.RunBilling()
	eq(t, types(events), []string{"renewed"})
	eq(t, len(h.calls()), 1, "the renewal is fully covered by credit: basic costs 1000")
	renewal := h.invoices("c1")[2]
	eq(t, []any{renewal.Lines, renewal.TotalCents, renewal.Status},
		[]any{[]Line{{"basic subscription", 1000}, {"Account credit", -1000}}, int64(0), "paid"})
	eq(t, h.sub("c1").CreditCents, int64(0))
}

func TestPartialAccountCreditReducesNextCharge(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "pro", 0)
	h.at(10 * day) // two thirds remain
	h.change("c1", "basic")
	eq(t, h.sub("c1").CreditCents, int64(1333))
	h.at(period)
	h.b.RunBilling()
	eq(t, len(h.calls()), 1, "credit of 1333 covers the 1000 renewal entirely")
	eq(t, h.sub("c1").CreditCents, int64(333))
	h.at(2 * period)
	h.b.RunBilling()
	calls := h.calls()
	eq(t, calls[len(calls)-1].AmountCents, int64(667))
	eq(t, h.sub("c1").CreditCents, int64(0))
}

func TestDeclinedUpgradeChangesNothing(t *testing.T) {
	defer guard(t)
	h := setup(t, "ok", "decline")
	h.subscribe("c1", "basic", 0)
	h.at(15 * day)
	_, err := h.b.ChangePlan("c1", "pro")
	wantCode(t, err, "payment_failed")
	eq(t, h.sub("c1").PlanID, "basic")
	eq(t, h.invoices("c1")[1].Status, "void")
}

func TestChangePlanDuringTrialIsFreeAndImmediate(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "basic", 14)
	sub := h.change("c1", "pro")
	eq(t, []string{sub.PlanID, sub.Status}, []string{"pro", "trialing"})
	eq(t, len(h.calls()), 0)
	eq(t, len(h.invoices("c1")), 0)
}

func TestPlanChangeValidation(t *testing.T) {
	defer guard(t)
	h := setup(t, "ok", "decline")
	_, err := h.b.ChangePlan("ghost", "pro")
	wantCode(t, err, "no_subscription")
	h.subscribe("c1", "basic", 0)
	_, err = h.b.ChangePlan("c1", "basic")
	wantCode(t, err, "same_plan")
	_, err = h.b.ChangePlan("c1", "gold")
	wantCode(t, err, "unknown_plan")
	h.at(period)
	h.b.RunBilling()
	eq(t, h.sub("c1").Status, "past_due")
	_, err = h.b.ChangePlan("c1", "pro")
	wantCode(t, err, "invalid_state")
	h.cancel("c1", false)
	_, err = h.b.ChangePlan("c1", "pro")
	wantCode(t, err, "no_subscription")
}

// ------------------------------------------------------------------ reads

func TestReadsReturnCopies(t *testing.T) {
	defer guard(t)
	h := setup(t)
	h.subscribe("c1", "basic", 0)
	s := h.sub("c1")
	s.Status = "hacked"
	invs := h.invoices("c1")
	invs[0].TotalCents = 0
	invs[0].Lines[0].AmountCents = 1
	*invs[0].PaidAt = 0
	invs[0].Lines = append(invs[0].Lines, Line{"free money", -1000})
	eq(t, h.sub("c1").Status, "active")
	got := h.invoices("c1")[0]
	eq(t, got.TotalCents, int64(1000))
	eq(t, got.Lines, []Line{{"basic subscription", 1000}})
	eq(t, got.PaidAt, p(start))
}

func TestCustomersAreIndependent(t *testing.T) {
	defer guard(t)
	h := setup(t, "ok", "ok", "ok", "decline")
	h.subscribe("good", "basic", 0)
	h.subscribe("bad", "basic", 0)
	h.at(period)
	events := h.b.RunBilling()
	got := [][2]string{}
	for _, e := range events {
		got = append(got, [2]string{e.CustomerID, e.Type})
	}
	eq(t, got, [][2]string{{"good", "renewed"}, {"bad", "payment_failed"}})
	eq(t, []string{h.sub("good").Status, h.sub("bad").Status}, []string{"active", "past_due"})
	eq(t, len(h.calls()), 4)
}
