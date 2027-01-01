package lesson

import (
	"context"
	"errors"
	"reflect"
	"testing"
	"time"
)

type fakeInventory struct {
	stock        map[string]int
	reservations map[string][]Item
	failReserve  error
	failRelease  error
}

func newInventory(stock map[string]int) *fakeInventory {
	return &fakeInventory{stock: stock, reservations: map[string][]Item{}}
}

func (f *fakeInventory) Reserve(_ context.Context, orderID string, items []Item) (string, error) {
	if f.failReserve != nil {
		return "", f.failReserve
	}
	for _, it := range items {
		if f.stock[it.SKU] < it.Qty {
			return "", errors.New("out of stock")
		}
	}
	for _, it := range items {
		f.stock[it.SKU] -= it.Qty
	}
	id := "r-" + orderID
	f.reservations[id] = items
	return id, nil
}

func (f *fakeInventory) Release(_ context.Context, id string) error {
	if f.failRelease != nil {
		return f.failRelease
	}
	for _, it := range f.reservations[id] {
		f.stock[it.SKU] += it.Qty
	}
	delete(f.reservations, id)
	return nil
}

type charge struct {
	amount     int
	token, key string
}

type fakePayments struct {
	fail    error
	charges []charge
}

func (f *fakePayments) Charge(_ context.Context, amount int, token, key string) error {
	if f.fail != nil {
		return f.fail
	}
	f.charges = append(f.charges, charge{amount, token, key})
	return nil
}

type fakeMailer struct {
	fail error
	sent [][2]string
}

func (f *fakeMailer) Send(_ context.Context, to, orderID string) error {
	if f.fail != nil {
		return f.fail
	}
	f.sent = append(f.sent, [2]string{to, orderID})
	return nil
}

var order = Order{Items: []Item{{"pen", 2}}, AmountCents: 500, PaymentToken: "tok", Email: "a@x.com"}
var paidAt = time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)

func setup(p *fakePayments, inv *fakeInventory, m *fakeMailer) (*Checkout, *[]error) {
	var reported []error
	n := 0
	return &Checkout{
		Payments: p, Inventory: inv, Mailer: m,
		Now:     func() time.Time { return paidAt },
		IDs:     func() string { n++; return "o" + string(rune('0'+n)) },
		OnError: func(err error) { reported = append(reported, err) },
	}, &reported
}

func TestHappyPath(t *testing.T) {
	p, inv, m := &fakePayments{}, newInventory(map[string]int{"pen": 5}), &fakeMailer{}
	c, reported := setup(p, inv, m)
	r, err := c.Place(context.Background(), order)
	if err != nil || r != (Receipt{"o1", "paid", paidAt}) {
		t.Fatalf("r=%+v err=%v", r, err)
	}
	if !reflect.DeepEqual(p.charges, []charge{{500, "tok", "o1"}}) || inv.stock["pen"] != 3 || len(m.sent) != 1 || len(*reported) != 0 {
		t.Fatalf("charges=%v stock=%v sent=%v reported=%v", p.charges, inv.stock, m.sent, *reported)
	}
}

func TestReservationFailureChargesNothing(t *testing.T) {
	p := &fakePayments{}
	c, _ := setup(p, newInventory(map[string]int{"pen": 1}), &fakeMailer{})
	if _, err := c.Place(context.Background(), order); err == nil || len(p.charges) != 0 {
		t.Fatalf("err=%v charges=%v", err, p.charges)
	}
}

func TestPaymentFailureReleasesTheReservation(t *testing.T) {
	declined := errors.New("card declined")
	inv, m := newInventory(map[string]int{"pen": 5}), &fakeMailer{}
	c, reported := setup(&fakePayments{fail: declined}, inv, m)
	if _, err := c.Place(context.Background(), order); !errors.Is(err, declined) {
		t.Fatalf("err=%v", err)
	}
	if inv.stock["pen"] != 5 || len(inv.reservations) != 0 || len(m.sent) != 0 || len(*reported) != 0 {
		t.Fatalf("stock=%v reservations=%v sent=%v reported=%v", inv.stock, inv.reservations, m.sent, *reported)
	}
}

func TestReleaseFailureIsReportedButThePaymentErrorWins(t *testing.T) {
	declined, releaseFailed := errors.New("card declined"), errors.New("release failed")
	inv := newInventory(map[string]int{"pen": 5})
	inv.failRelease = releaseFailed
	c, reported := setup(&fakePayments{fail: declined}, inv, &fakeMailer{})
	if _, err := c.Place(context.Background(), order); !errors.Is(err, declined) {
		t.Fatalf("err=%v", err)
	}
	if len(*reported) != 1 || !errors.Is((*reported)[0], releaseFailed) {
		t.Fatalf("reported=%v", *reported)
	}
}

func TestMailFailureDoesNotUndoThePayment(t *testing.T) {
	timeout := errors.New("smtp timeout")
	p, inv := &fakePayments{}, newInventory(map[string]int{"pen": 5})
	c, reported := setup(p, inv, &fakeMailer{fail: timeout})
	r, err := c.Place(context.Background(), order)
	if err != nil || r.Status != "paid" || len(p.charges) != 1 || inv.stock["pen"] != 3 {
		t.Fatalf("r=%+v err=%v", r, err)
	}
	if len(*reported) != 1 || !errors.Is((*reported)[0], timeout) {
		t.Fatalf("reported=%v", *reported)
	}
}

func TestNilOnErrorIsAllowed(t *testing.T) {
	c, _ := setup(&fakePayments{}, newInventory(map[string]int{"pen": 5}), &fakeMailer{fail: errors.New("x")})
	c.OnError = nil
	if _, err := c.Place(context.Background(), order); err != nil {
		t.Fatal(err)
	}
}
