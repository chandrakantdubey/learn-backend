package orderbook

import (
	"fmt"
	"reflect"
	"regexp"
	"testing"
	"time"
)

func clock() int64 { return 1000 }

// protect turns a panic (such as the starter's TODO) into a test failure, so one
// unfinished function does not hide the results of the other tests.
func protect(t *testing.T) {
	t.Helper()
	if r := recover(); r != nil {
		t.Fatalf("panic: %v", r)
	}
}

func limit(id, owner, side string, price, qty int64, tif ...string) Order {
	o := Order{ID: id, Owner: owner, Side: side, Type: Limit, Price: price, Qty: qty}
	if len(tif) > 0 {
		o.TIF = tif[0]
	}
	return o
}

func market(id, owner, side string, qty int64) Order {
	return Order{ID: id, Owner: owner, Side: side, Type: Market, Qty: qty}
}

type fill struct{ Price, Qty int64 }

func checkSummary(t *testing.T, r Result, status string, filled, remaining int64, fills ...fill) {
	t.Helper()
	got := []fill{}
	for _, x := range r.Trades {
		got = append(got, fill{x.Price, x.Qty})
	}
	if fills == nil {
		fills = []fill{}
	}
	if r.Status != status || r.Filled != filled || r.Remaining != remaining || !reflect.DeepEqual(got, fills) {
		t.Fatalf("got [%s %d %d %v], want [%s %d %d %v]", r.Status, r.Filled, r.Remaining, got, status, filled, remaining, fills)
	}
}

func ptr(v int64) *int64 { return &v }

func checkBest(t *testing.T, b *OrderBook, bid, ask *int64) {
	t.Helper()
	got := b.Best()
	if !reflect.DeepEqual(got, Best{Bid: bid, Ask: ask}) {
		show := func(p *int64) string {
			if p == nil {
				return "nil"
			}
			return fmt.Sprint(*p)
		}
		t.Fatalf("Best = {%s %s}, want {%s %s}", show(got.Bid), show(got.Ask), show(bid), show(ask))
	}
}

func checkLevels(t *testing.T, got []Level, want ...Level) {
	t.Helper()
	if len(got) == 0 && len(want) == 0 {
		return
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("levels = %v, want %v", got, want)
	}
}

func remainingOf(t *testing.T, b *OrderBook, id string) int64 {
	t.Helper()
	o, ok := b.Order(id)
	if !ok {
		t.Fatalf("order %s is not resting", id)
	}
	return o.Remaining
}

func notResting(t *testing.T, b *OrderBook, id string) {
	t.Helper()
	if _, ok := b.Order(id); ok {
		t.Fatalf("order %s should not be resting", id)
	}
}

func lcg(seed uint32) func() float64 {
	state := seed
	return func() float64 {
		state = state*1664525 + 1013904223
		return float64(state) / 4294967296
	}
}

// ------------------------------------------------------------------ order book

func TestRestingOrdersShowUpInDepth(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(clock)
	checkSummary(t, book.Place(limit("b1", "a", Buy, 99, 10)), "resting", 0, 10)
	book.Place(limit("b2", "a", Buy, 99, 5))
	book.Place(limit("b3", "a", Buy, 98, 7))
	book.Place(limit("s1", "b", Sell, 101, 4))
	book.Place(limit("s2", "b", Sell, 102, 6))
	checkBest(t, book, ptr(99), ptr(101))
	d := book.Depth(DefaultDepth)
	checkLevels(t, d.Bids, Level{99, 15, 2}, Level{98, 7, 1})
	checkLevels(t, d.Asks, Level{101, 4, 1}, Level{102, 6, 1})
	checkLevels(t, book.Depth(1).Bids, Level{99, 15, 2})
	o, ok := book.Order("b3")
	if !ok || o != (RestingOrder{"b3", "a", Buy, 98, 7}) {
		t.Fatalf("Order(b3) = %+v, %v", o, ok)
	}
}

func TestEmptyBookReportsNoBestPrices(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	checkBest(t, book, nil, nil)
	d := book.Depth(DefaultDepth)
	checkLevels(t, d.Bids)
	checkLevels(t, d.Asks)
}

func TestCrossingOrderTradesAtRestingPrice(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(clock)
	book.Place(limit("s1", "seller", Sell, 100, 10))
	r := book.Place(limit("b1", "buyer", Buy, 105, 4))
	checkSummary(t, r, "filled", 4, 0, fill{100, 4})
	want := Trade{Seq: 1, Time: 1000, Price: 100, Qty: 4, MakerID: "s1", TakerID: "b1", BuyID: "b1", SellID: "s1", MakerOwner: "seller", TakerOwner: "buyer"}
	if r.Trades[0] != want {
		t.Fatalf("trade = %+v, want %+v", r.Trades[0], want)
	}
	if got := remainingOf(t, book, "s1"); got != 6 {
		t.Fatalf("maker remaining = %d", got)
	}
}

func TestSellTakerSwapsSides(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(clock)
	book.Place(limit("b1", "buyer", Buy, 100, 5))
	r := book.Place(limit("s1", "seller", Sell, 95, 5))
	checkSummary(t, r, "filled", 5, 0, fill{100, 5})
	tr := r.Trades[0]
	if got := []string{tr.BuyID, tr.SellID, tr.MakerID, tr.TakerID}; !reflect.DeepEqual(got, []string{"b1", "s1", "b1", "s1"}) {
		t.Fatalf("ids = %v", got)
	}
	checkBest(t, book, nil, nil)
}

func TestPartialFillRestsRemainder(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("s1", "x", Sell, 100, 3))
	r := book.Place(limit("b1", "y", Buy, 100, 10))
	checkSummary(t, r, "resting", 3, 7, fill{100, 3})
	if got := remainingOf(t, book, "b1"); got != 7 {
		t.Fatalf("remaining = %d", got)
	}
	checkBest(t, book, ptr(100), nil)
}

type makerFill struct {
	Maker string
	Price int64
	Qty   int64
}

func makers(r Result) []makerFill {
	out := []makerFill{}
	for _, x := range r.Trades {
		out = append(out, makerFill{x.MakerID, x.Price, x.Qty})
	}
	return out
}

func TestPricePriority(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("s_high", "a", Sell, 102, 5))
	book.Place(limit("s_low", "b", Sell, 100, 5))
	book.Place(limit("s_mid", "c", Sell, 101, 5))
	r := book.Place(limit("b1", "z", Buy, 102, 12))
	want := []makerFill{{"s_low", 100, 5}, {"s_mid", 101, 5}, {"s_high", 102, 2}}
	if !reflect.DeepEqual(makers(r), want) {
		t.Fatalf("trades = %v, want %v", makers(r), want)
	}
}

func TestTimePriority(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("first", "a", Sell, 100, 5))
	book.Place(limit("second", "b", Sell, 100, 5))
	book.Place(limit("third", "c", Sell, 100, 5))
	r := book.Place(limit("b1", "z", Buy, 100, 7))
	want := []makerFill{{"first", 100, 5}, {"second", 100, 2}}
	if !reflect.DeepEqual(makers(r), want) {
		t.Fatalf("trades = %v, want %v", makers(r), want)
	}
	if got := remainingOf(t, book, "second"); got != 3 {
		t.Fatalf("second remaining = %d", got)
	}
	checkLevels(t, book.Depth(DefaultDepth).Asks, Level{100, 8, 2})
}

func TestPartiallyFilledMakerKeepsPlace(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("first", "a", Sell, 100, 10))
	book.Place(limit("second", "b", Sell, 100, 10))
	book.Place(limit("t1", "z", Buy, 100, 4))
	r := book.Place(limit("t2", "z", Buy, 100, 8))
	want := []makerFill{{"first", 100, 6}, {"second", 100, 2}}
	if !reflect.DeepEqual(makers(r), want) {
		t.Fatalf("trades = %v, want %v", makers(r), want)
	}
}

func TestNonCrossingLimitDoesNotTrade(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("s1", "a", Sell, 100, 5))
	checkSummary(t, book.Place(limit("b1", "b", Buy, 99, 5)), "resting", 0, 5)
	checkBest(t, book, ptr(99), ptr(100))
}

func TestMarketOrdersSweepAndNeverRest(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("s1", "a", Sell, 100, 3))
	book.Place(limit("s2", "a", Sell, 105, 3))
	checkSummary(t, book.Place(market("m1", "b", Buy, 5)), "filled", 5, 0, fill{100, 3}, fill{105, 2})
	checkSummary(t, book.Place(market("m2", "b", Buy, 10)), "cancelled", 1, 9, fill{105, 1})
	checkSummary(t, book.Place(market("m3", "b", Buy, 5)), "cancelled", 0, 5)
	checkBest(t, book, nil, nil)
}

func TestIOC(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("s1", "a", Sell, 100, 3))
	checkSummary(t, book.Place(limit("b1", "b", Buy, 100, 10, IOC)), "cancelled", 3, 7, fill{100, 3})
	notResting(t, book, "b1")
	checkSummary(t, book.Place(limit("b2", "b", Buy, 90, 1, IOC)), "cancelled", 0, 1)
}

func TestFOKFillsCompletelyOrChangesNothing(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("s1", "a", Sell, 100, 3))
	book.Place(limit("s2", "a", Sell, 101, 3))
	before := book.Depth(DefaultDepth)
	nope := book.Place(limit("f1", "b", Buy, 101, 7, FOK))
	if nope.Status != "rejected" || nope.Reason != "fok_unfillable" || len(nope.Trades) != 0 {
		t.Fatalf("got %+v", nope)
	}
	if !reflect.DeepEqual(book.Depth(DefaultDepth), before) {
		t.Fatal("the book changed")
	}
	if got := book.Place(limit("f2", "b", Buy, 100, 4, FOK)); got.Reason != "fok_unfillable" {
		t.Fatalf("got %+v", got)
	}
	checkSummary(t, book.Place(limit("f3", "b", Buy, 101, 6, FOK)), "filled", 6, 0, fill{100, 3}, fill{101, 3})
}

func TestSelfTradePrevention(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("mine", "x", Sell, 100, 5))
	book.Place(limit("theirs", "y", Sell, 101, 5))
	r := book.Place(limit("b1", "x", Buy, 105, 8))
	checkSummary(t, r, "cancelled", 0, 8)
	if r.Reason != "self_trade" {
		t.Fatalf("reason = %q", r.Reason)
	}
	if got := remainingOf(t, book, "mine"); got != 5 {
		t.Fatalf("mine remaining = %d", got)
	}
	notResting(t, book, "b1")

	book2 := NewOrderBook(nil)
	book2.Place(limit("theirs", "y", Sell, 100, 2))
	book2.Place(limit("mine", "x", Sell, 101, 5))
	r2 := book2.Place(limit("b1", "x", Buy, 105, 8))
	checkSummary(t, r2, "cancelled", 2, 6, fill{100, 2})
	if r2.Reason != "self_trade" {
		t.Fatalf("reason = %q", r2.Reason)
	}
	if got := remainingOf(t, book2, "mine"); got != 5 {
		t.Fatalf("mine remaining = %d", got)
	}
}

func TestFOKTreatsSelfTradeBarrierAsUnfillable(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("theirs", "y", Sell, 100, 2))
	book.Place(limit("mine", "x", Sell, 101, 5))
	if r := book.Place(limit("f", "x", Buy, 105, 4, FOK)); r.Reason != "fok_unfillable" {
		t.Fatalf("got %+v", r)
	}
	if got := remainingOf(t, book, "theirs"); got != 2 {
		t.Fatalf("nothing may trade, remaining = %d", got)
	}
}

func TestCancelRemovesOrderAndEmptyLevel(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("b1", "a", Buy, 99, 5))
	book.Place(limit("b2", "a", Buy, 98, 5))
	if !book.Cancel("b1") || book.Cancel("b1") || book.Cancel("nope") {
		t.Fatal("Cancel results are wrong")
	}
	checkBest(t, book, ptr(98), nil)
	checkSummary(t, book.Place(limit("s1", "b", Sell, 90, 5)), "filled", 5, 0, fill{98, 5})
}

func TestFilledMakerCannotBeCancelled(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("s1", "a", Sell, 100, 1))
	book.Place(limit("b1", "b", Buy, 100, 1))
	if book.Cancel("s1") {
		t.Fatal("a filled order was cancelled")
	}
}

func TestValidationRejectsWithoutConsumingIDs(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	bad := []Order{
		limit("x", "a", Buy, 0, 1), limit("x", "a", Buy, -1, 1), limit("x", "a", Buy, 10, 0), limit("x", "a", Buy, 10, -3),
		limit("x", "a", Buy, 10, MaxSafeInteger+1), limit("x", "a", Buy, MaxSafeInteger+1, 1),
		limit("x", "a", "hold", 10, 1), limit("x", "a", Buy, 10, 1, "DAY"),
		{ID: "x", Owner: "a", Side: Buy, Type: "stop", Price: 10, Qty: 1},
		{ID: "x", Owner: "a", Side: Buy, Type: Limit, Qty: 1},
		{ID: "x", Owner: "a", Side: Buy, Type: Market, Price: 10, Qty: 1},
		{ID: "x", Owner: "a", Side: Buy, Qty: 1, Price: 10},
		limit("", "a", Buy, 10, 1), limit("x", "", Buy, 10, 1),
	}
	for _, order := range bad {
		r := book.Place(order)
		if r.Status != "rejected" || r.Reason != "invalid_order" || len(r.Trades) != 0 {
			t.Fatalf("%+v: got %+v", order, r)
		}
	}
	d := book.Depth(DefaultDepth)
	checkLevels(t, d.Bids)
	checkLevels(t, d.Asks)
	if r := book.Place(limit("x", "a", Buy, 10, 1)); r.Status != "resting" {
		t.Fatalf("the id was consumed by a rejected order: %+v", r)
	}
}

func TestMaxSafeIntegerQuantityIsValid(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	if r := book.Place(limit("big", "a", Sell, 1, MaxSafeInteger)); r.Status != "resting" {
		t.Fatalf("got %+v", r)
	}
}

func TestDuplicateIDs(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	book.Place(limit("dup", "a", Sell, 100, 1))
	if r := book.Place(limit("dup", "b", Sell, 100, 1)); r.Reason != "duplicate_id" {
		t.Fatalf("got %+v", r)
	}
	book.Place(limit("t", "b", Buy, 100, 1))
	if r := book.Place(limit("dup", "a", Sell, 100, 1)); r.Reason != "duplicate_id" {
		t.Fatalf("got %+v", r)
	}
}

func TestTradeSequenceAndTimestamps(t *testing.T) {
	defer guard(t)
	defer protect(t)
	now := int64(5)
	book := NewOrderBook(func() int64 { now++; return now - 1 })
	book.Place(limit("s1", "a", Sell, 100, 1))
	book.Place(limit("s2", "a", Sell, 100, 1))
	r := book.Place(limit("b1", "b", Buy, 100, 2))
	got := [][2]int64{}
	for _, x := range r.Trades {
		got = append(got, [2]int64{x.Seq, x.Time})
	}
	if !reflect.DeepEqual(got, [][2]int64{{1, 5}, {2, 6}}) {
		t.Fatalf("seq/time = %v", got)
	}
	if r2 := book.Place(limit("s3", "a", Sell, 100, 1)); len(r2.Trades) != 0 {
		t.Fatalf("got %+v", r2.Trades)
	}
	if r3 := book.Place(limit("b2", "b", Buy, 100, 1)); r3.Trades[0].Seq != 3 {
		t.Fatalf("seq = %d", r3.Trades[0].Seq)
	}
}

func assertNotCrossed(t *testing.T, b *OrderBook, context string) {
	t.Helper()
	best := b.Best()
	if best.Bid != nil && best.Ask != nil && *best.Bid >= *best.Ask {
		t.Fatalf("crossed %s: %d / %d", context, *best.Bid, *best.Ask)
	}
}

func TestPerformance20000Orders(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	rand := lcg(12345)
	start := time.Now()
	for i := 0; i < 20_000; i++ {
		side := Sell
		if rand() < 0.5 {
			side = Buy
		}
		price := 1000 + int64(rand()*200) - 100
		book.Place(limit(fmt.Sprintf("o%d", i), fmt.Sprintf("u%d", i%50), side, price, 1+int64(rand()*10)))
	}
	if elapsed := time.Since(start); elapsed > 2*time.Second {
		t.Fatalf("took %v", elapsed)
	}
	assertNotCrossed(t, book, "after the run")
}

func TestBookNeverCrossedAfterRandomActivity(t *testing.T) {
	defer guard(t)
	defer protect(t)
	book := NewOrderBook(nil)
	rand := lcg(99)
	tifs := []string{GTC, GTC, IOC}
	for i := 0; i < 2000; i++ {
		owner := fmt.Sprintf("u%d", int(rand()*5))
		side := Sell
		if rand() < 0.5 {
			side = Buy
		}
		price := 90 + int64(rand()*20)
		qty := 1 + int64(rand()*5)
		book.Place(limit(fmt.Sprintf("o%d", i), owner, side, price, qty, tifs[i%3]))
		if i%7 == 0 {
			book.Cancel(fmt.Sprintf("o%d", int(rand()*float64(i))))
		}
		assertNotCrossed(t, book, fmt.Sprintf("at step %d", i))
	}
}

// ------------------------------------------------------------------ exchange

func market1() *Exchange {
	ex := NewExchange(clock)
	mustDeposit(ex, "alice", AssetQuote, 10_000)
	mustDeposit(ex, "bob", AssetBase, 100)
	return ex
}

func mustDeposit(ex *Exchange, owner, asset string, amount int64) {
	if err := ex.Deposit(owner, asset, amount); err != nil {
		panic(err)
	}
}

func bal(baseAvail, baseLocked, quoteAvail, quoteLocked int64) Balances {
	return Balances{Base: Balance{baseAvail, baseLocked}, Quote: Balance{quoteAvail, quoteLocked}}
}

func checkBalances(t *testing.T, ex *Exchange, owner string, want Balances) {
	t.Helper()
	if got := ex.Balances(owner); got != want {
		t.Fatalf("Balances(%s) = %+v, want %+v", owner, got, want)
	}
}

func checkTotals(t *testing.T, ex *Exchange, base, quote int64) {
	t.Helper()
	if got := ex.Totals(); got != (Totals{base, quote}) {
		t.Fatalf("Totals = %+v, want {%d %d}", got, base, quote)
	}
}

func buyOrder(owner string, price, qty int64, tif ...string) ExchangeOrder {
	o := ExchangeOrder{Owner: owner, Side: Buy, Price: price, Qty: qty}
	if len(tif) > 0 {
		o.TIF = tif[0]
	}
	return o
}

func sellOrder(owner string, price, qty int64) ExchangeOrder {
	return ExchangeOrder{Owner: owner, Side: Sell, Price: price, Qty: qty}
}

func TestDepositsAndBalances(t *testing.T) {
	defer guard(t)
	defer protect(t)
	ex := market1()
	checkBalances(t, ex, "alice", bal(0, 0, 10_000, 0))
	checkBalances(t, ex, "nobody", bal(0, 0, 0, 0))
	checkTotals(t, ex, 100, 10_000)
	for _, amount := range []int64{0, -5, MaxSafeInteger + 1} {
		if err := ex.Deposit("alice", AssetQuote, amount); err != ErrInvalidAmount {
			t.Fatalf("Deposit(%d) error = %v, want ErrInvalidAmount", amount, err)
		}
	}
	if err := ex.Deposit("alice", "gold", 5); err != ErrInvalidAsset {
		t.Fatalf("error = %v, want ErrInvalidAsset", err)
	}
	checkTotals(t, ex, 100, 10_000)
}

func TestLockAndUnlock(t *testing.T) {
	defer guard(t)
	defer protect(t)
	ex := market1()
	r := ex.PlaceOrder(buyOrder("alice", 50, 10))
	if r.Status != "resting" || !regexp.MustCompile(`^o\d+$`).MatchString(r.ID) {
		t.Fatalf("got %+v", r)
	}
	if got := ex.Balances("alice").Quote; got != (Balance{9500, 500}) {
		t.Fatalf("quote = %+v", got)
	}
	s := ex.PlaceOrder(sellOrder("bob", 60, 30))
	if got := ex.Balances("bob").Base; got != (Balance{70, 30}) {
		t.Fatalf("base = %+v", got)
	}
	if !ex.CancelOrder("alice", r.ID) || ex.CancelOrder("alice", r.ID) {
		t.Fatal("cancel results are wrong")
	}
	if got := ex.Balances("alice").Quote; got != (Balance{10_000, 0}) {
		t.Fatalf("quote = %+v", got)
	}
	if ex.CancelOrder("alice", s.ID) {
		t.Fatal("only the owner can cancel")
	}
	if !ex.CancelOrder("bob", s.ID) {
		t.Fatal("the owner could not cancel")
	}
	if got := ex.Balances("bob").Base; got != (Balance{100, 0}) {
		t.Fatalf("base = %+v", got)
	}
}

func TestOrderIDsAreSequential(t *testing.T) {
	defer guard(t)
	defer protect(t)
	ex := market1()
	var ids []string
	for i := 0; i < 3; i++ {
		ids = append(ids, ex.PlaceOrder(buyOrder("alice", 1, 1)).ID)
	}
	if !reflect.DeepEqual(ids, []string{"o1", "o2", "o3"}) {
		t.Fatalf("ids = %v", ids)
	}
}

func TestInsufficientFunds(t *testing.T) {
	defer guard(t)
	defer protect(t)
	ex := market1()
	buy := ex.PlaceOrder(buyOrder("alice", 101, 100))
	if buy.Status != "rejected" || buy.Reason != "insufficient_funds" || buy.Filled != 0 || buy.Remaining != 100 || len(buy.Trades) != 0 {
		t.Fatalf("got %+v", buy)
	}
	if r := ex.PlaceOrder(sellOrder("bob", 10, 101)); r.Reason != "insufficient_funds" {
		t.Fatalf("got %+v", r)
	}
	if r := ex.PlaceOrder(sellOrder("carol", 10, 1)); r.Reason != "insufficient_funds" {
		t.Fatalf("got %+v", r)
	}
	d := ex.Book.Depth(DefaultDepth)
	checkLevels(t, d.Bids)
	checkLevels(t, d.Asks)
	checkTotals(t, ex, 100, 10_000)
	if r := ex.PlaceOrder(buyOrder("alice", 0, 1)); r.Status != "rejected" {
		t.Fatalf("got %+v", r)
	}
	checkBalances(t, ex, "alice", bal(0, 0, 10_000, 0))
}

func TestTradeSettlesAndRefundsPriceImprovement(t *testing.T) {
	defer guard(t)
	defer protect(t)
	ex := market1()
	ex.PlaceOrder(sellOrder("bob", 40, 10))
	if r := ex.PlaceOrder(buyOrder("alice", 50, 10)); r.Status != "filled" {
		t.Fatalf("got %+v", r)
	}
	checkBalances(t, ex, "alice", bal(10, 0, 9600, 0))
	checkBalances(t, ex, "bob", bal(90, 0, 400, 0))
	checkTotals(t, ex, 100, 10_000)
}

func TestPartialFillsKeepRemainderLocked(t *testing.T) {
	defer guard(t)
	defer protect(t)
	ex := market1()
	ex.PlaceOrder(sellOrder("bob", 40, 4))
	r := ex.PlaceOrder(buyOrder("alice", 50, 10))
	if r.Status != "resting" {
		t.Fatalf("got %+v", r)
	}
	checkBalances(t, ex, "alice", bal(4, 0, 9500+40, 300))
	checkBalances(t, ex, "bob", bal(96, 0, 160, 0))
	if !ex.CancelOrder("alice", r.ID) {
		t.Fatal("cancel failed")
	}
	if got := ex.Balances("alice").Quote; got != (Balance{9840, 0}) {
		t.Fatalf("quote = %+v", got)
	}
}

func TestRestingMakerIsSettledWithLockedFunds(t *testing.T) {
	defer guard(t)
	defer protect(t)
	ex := market1()
	ex.PlaceOrder(buyOrder("alice", 55, 10))
	if r := ex.PlaceOrder(sellOrder("bob", 50, 10)); r.Status != "filled" {
		t.Fatalf("got %+v", r)
	}
	checkBalances(t, ex, "alice", bal(10, 0, 9450, 0))
	checkBalances(t, ex, "bob", bal(90, 0, 550, 0))
}

func TestIOCAndFOKUnlockWhatDoesNotTrade(t *testing.T) {
	defer guard(t)
	defer protect(t)
	ex := market1()
	ex.PlaceOrder(sellOrder("bob", 40, 3))
	if r := ex.PlaceOrder(buyOrder("alice", 50, 10, IOC)); r.Status != "cancelled" {
		t.Fatalf("got %+v", r)
	}
	checkBalances(t, ex, "alice", bal(3, 0, 9880, 0))
	if r := ex.PlaceOrder(buyOrder("alice", 50, 10, FOK)); r.Status != "rejected" {
		t.Fatalf("got %+v", r)
	}
	if got := ex.Balances("alice").Quote; got != (Balance{9880, 0}) {
		t.Fatalf("quote = %+v", got)
	}
}

func TestSelfTradeStopUnlocksTakerRemainder(t *testing.T) {
	defer guard(t)
	defer protect(t)
	ex := NewExchange(clock)
	mustDeposit(ex, "alice", AssetQuote, 1000)
	mustDeposit(ex, "alice", AssetBase, 10)
	ex.PlaceOrder(sellOrder("alice", 10, 5))
	if r := ex.PlaceOrder(buyOrder("alice", 10, 5)); r.Reason != "self_trade" {
		t.Fatalf("got %+v", r)
	}
	checkBalances(t, ex, "alice", bal(5, 5, 1000, 0))
}

func TestConservationUnderRandomTrading(t *testing.T) {
	defer guard(t)
	defer protect(t)
	ex := NewExchange(clock)
	owners := []string{"a", "b", "c", "d", "e"}
	for _, o := range owners {
		mustDeposit(ex, o, AssetQuote, 5000)
		mustDeposit(ex, o, AssetBase, 200)
	}
	rand := lcg(2024)
	type placed struct{ owner, id string }
	var ids []placed
	tifs := []string{GTC, GTC, IOC, FOK}
	for i := 0; i < 1500; i++ {
		owner := owners[int(rand()*float64(len(owners)))]
		side := Sell
		if rand() < 0.5 {
			side = Buy
		}
		price := 8 + int64(rand()*5)
		qty := 1 + int64(rand()*20)
		tif := tifs[int(rand()*4)]
		r := ex.PlaceOrder(ExchangeOrder{Owner: owner, Side: side, Price: price, Qty: qty, TIF: tif})
		if r.Status == "resting" {
			ids = append(ids, placed{owner, r.ID})
		}
		if rand() < 0.2 && len(ids) > 0 {
			p := ids[int(rand()*float64(len(ids)))]
			ex.CancelOrder(p.owner, p.id)
		}
		if got := ex.Totals(); got != (Totals{1000, 25_000}) {
			t.Fatalf("step %d: totals = %+v", i, got)
		}
		for _, o := range owners {
			b := ex.Balances(o)
			for _, v := range []int64{b.Base.Available, b.Base.Locked, b.Quote.Available, b.Quote.Locked} {
				if v < 0 {
					t.Fatalf("negative balance for %s at step %d: %+v", o, i, b)
				}
			}
		}
	}
	for _, p := range ids {
		ex.CancelOrder(p.owner, p.id)
	}
	for _, o := range owners {
		b := ex.Balances(o)
		if b.Base.Locked+b.Quote.Locked != 0 {
			t.Fatalf("%s still has locked funds: %+v", o, b)
		}
	}
}

// ------------------------------------------------------------------ candles

func tr(seq, time, price, qty int64) Trade {
	return Trade{Seq: seq, Time: time, Price: price, Qty: qty}
}

func TestOHLCVGroupsTrades(t *testing.T) {
	defer guard(t)
	defer protect(t)
	trades := []Trade{tr(1, 1000, 100, 5), tr(2, 1500, 105, 2), tr(3, 1900, 98, 1), tr(4, 2000, 99, 4), tr(5, 5100, 120, 3)}
	got, err := OHLCV(trades, 1000)
	want := []Candle{
		{1000, 100, 105, 98, 98, 8, 3},
		{2000, 99, 99, 99, 99, 4, 1},
		{5000, 120, 120, 120, 120, 3, 1},
	}
	if err != nil || !reflect.DeepEqual(got, want) {
		t.Fatalf("got %+v, %v; want %+v", got, err, want)
	}
}

func TestOHLCVOrdersByTimeThenSeqEmptyAndValidation(t *testing.T) {
	defer guard(t)
	defer protect(t)
	trades := []Trade{tr(3, 10, 3, 1), tr(1, 10, 1, 1), tr(2, 10, 2, 1), tr(0, 5, 7, 1)}
	got, err := OHLCV(trades, 100)
	if err != nil || !reflect.DeepEqual(got, []Candle{{0, 7, 7, 1, 3, 4, 4}}) {
		t.Fatalf("got %+v, %v", got, err)
	}
	empty, err := OHLCV(nil, 60_000)
	if err != nil || len(empty) != 0 {
		t.Fatalf("got %+v, %v", empty, err)
	}
	for _, bad := range []int64{0, -1} {
		if _, err := OHLCV(nil, bad); err != ErrInvalidInterval {
			t.Fatalf("OHLCV(nil, %d) error = %v, want ErrInvalidInterval", bad, err)
		}
	}
}

func TestOHLCVDoesNotModifyItsInput(t *testing.T) {
	defer guard(t)
	defer protect(t)
	trades := []Trade{tr(2, 10, 2, 1), tr(1, 10, 1, 1)}
	if _, err := OHLCV(trades, 100); err != nil {
		t.Fatal(err)
	}
	if trades[0].Seq != 2 || trades[1].Seq != 1 {
		t.Fatalf("input was reordered: %+v", trades)
	}
}

func TestOHLCVOfRealBookTrades(t *testing.T) {
	defer guard(t)
	defer protect(t)
	var now int64
	book := NewOrderBook(func() int64 { now += 400; return now })
	book.Place(limit("s1", "a", Sell, 100, 10))
	var trades []Trade
	for _, p := range []int64{100, 100, 100} {
		trades = append(trades, book.Place(limit(fmt.Sprintf("b%d", len(trades)), "b", Buy, p, 2)).Trades...)
	}
	candles, err := OHLCV(trades, 1000)
	if err != nil {
		t.Fatal(err)
	}
	var volume int64
	var starts []int64
	for _, c := range candles {
		volume += c.Volume
		starts = append(starts, c.Start)
	}
	if volume != 6 || !reflect.DeepEqual(starts, []int64{0, 1000}) {
		t.Fatalf("volume %d, starts %v", volume, starts)
	}
}
