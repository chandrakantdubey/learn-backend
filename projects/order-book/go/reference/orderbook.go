// Package orderbook is a stock exchange core: a price-time priority matching
// engine, a settlement layer that locks funds, and a candle aggregator.
package orderbook

import (
	"errors"
	"sort"
	"strconv"
	"time"
)

// MaxSafeInteger is the largest quantity or price accepted (2^53 - 1).
const MaxSafeInteger int64 = 1<<53 - 1

// Sides, order types and time in force.
const (
	Buy    = "buy"
	Sell   = "sell"
	Limit  = "limit"
	Market = "market"
	GTC    = "GTC"
	IOC    = "IOC"
	FOK    = "FOK"
)

// Result statuses.
const (
	StatusFilled    = "filled"
	StatusResting   = "resting"
	StatusCancelled = "cancelled"
	StatusRejected  = "rejected"
)

// Result reasons.
const (
	ReasonInvalidOrder      = "invalid_order"
	ReasonDuplicateID       = "duplicate_id"
	ReasonFOKUnfillable     = "fok_unfillable"
	ReasonSelfTrade         = "self_trade"
	ReasonInsufficientFunds = "insufficient_funds"
)

// Assets for Exchange.Deposit.
const (
	AssetBase  = "base"
	AssetQuote = "quote"
)

// DefaultDepth is the number of price levels the specification's depth() returns by default.
const DefaultDepth = 5

// Errors returned by Exchange.Deposit and OHLCV (RangeError in the specification).
var (
	ErrInvalidAsset    = errors.New("asset must be base or quote")
	ErrInvalidAmount   = errors.New("amount must be a positive integer")
	ErrInvalidInterval = errors.New("intervalMs must be a positive integer")
)

func isPositive(n int64) bool { return n > 0 && n <= MaxSafeInteger }

// Order is the input of OrderBook.Place. Price is 0 for market orders. An empty TIF means GTC.
type Order struct {
	ID    string
	Owner string
	Side  string
	Type  string
	Price int64
	Qty   int64
	TIF   string
}

// Trade is one execution. Time is the book's clock value in milliseconds.
type Trade struct {
	Seq        int64
	Time       int64
	Price      int64
	Qty        int64
	MakerID    string
	TakerID    string
	BuyID      string
	SellID     string
	MakerOwner string
	TakerOwner string
}

// Result is what Place and Exchange.PlaceOrder return. Reason is empty when there is none.
type Result struct {
	ID        string
	Status    string
	Filled    int64
	Remaining int64
	Trades    []Trade
	Reason    string
}

// RestingOrder describes an order that is in the book.
type RestingOrder struct {
	ID        string
	Owner     string
	Side      string
	Price     int64
	Remaining int64
}

// Level aggregates the resting orders at one price.
type Level struct {
	Price  int64
	Qty    int64
	Orders int
}

// Depth lists price levels, best first.
type Depth struct {
	Bids []Level
	Asks []Level
}

// Best holds the best bid and ask; nil means that side is empty.
type Best struct {
	Bid *int64
	Ask *int64
}

// Balance is the available and locked amount of one asset.
type Balance struct {
	Available int64
	Locked    int64
}

// Balances are the holdings of one owner.
type Balances struct {
	Base  Balance
	Quote Balance
}

// Totals are the sums of available plus locked over all owners.
type Totals struct {
	Base  int64
	Quote int64
}

// ExchangeOrder is the input of Exchange.PlaceOrder (always a limit order). An empty TIF means GTC.
type ExchangeOrder struct {
	Owner string
	Side  string
	Price int64
	Qty   int64
	TIF   string
}

// Candle is one OHLCV bar.
type Candle struct {
	Start  int64
	Open   int64
	High   int64
	Low    int64
	Close  int64
	Volume int64
	Trades int
}

type live struct {
	id, owner, side, typ string
	price, remaining     int64
}

// side keeps a FIFO queue per price and the prices sorted best first.
type bookSide struct {
	isBid  bool
	levels map[int64][]*live
	prices []int64
}

func newSide(isBid bool) *bookSide {
	return &bookSide{isBid: isBid, levels: map[int64][]*live{}}
}

func (s *bookSide) better(a, b int64) bool {
	if s.isBid {
		return a > b
	}
	return a < b
}

func (s *bookSide) best() (int64, bool) {
	if len(s.prices) == 0 {
		return 0, false
	}
	return s.prices[0], true
}

// index returns the position where price is, or would be inserted.
func (s *bookSide) index(price int64) int {
	return sort.Search(len(s.prices), func(i int) bool { return !s.better(s.prices[i], price) })
}

func (s *bookSide) add(o *live) {
	if _, ok := s.levels[o.price]; !ok {
		i := s.index(o.price)
		s.prices = append(s.prices, 0)
		copy(s.prices[i+1:], s.prices[i:])
		s.prices[i] = o.price
	}
	s.levels[o.price] = append(s.levels[o.price], o)
}

func (s *bookSide) remove(o *live) {
	queue := s.levels[o.price]
	for i, q := range queue {
		if q == o {
			queue = append(queue[:i], queue[i+1:]...)
			break
		}
	}
	if len(queue) == 0 {
		s.dropLevel(o.price)
		return
	}
	s.levels[o.price] = queue
}

func (s *bookSide) dropLevel(price int64) {
	delete(s.levels, price)
	i := s.index(price)
	s.prices = append(s.prices[:i], s.prices[i+1:]...)
}

// OrderBook is a matching engine for one symbol. It is not safe for concurrent use.
type OrderBook struct {
	now      func() int64
	bids     *bookSide
	asks     *bookSide
	resting  map[string]*live
	used     map[string]bool
	tradeSeq int64
}

// NewOrderBook creates an empty book. now returns milliseconds; nil means the wall clock.
func NewOrderBook(now func() int64) *OrderBook {
	if now == nil {
		now = func() int64 { return time.Now().UnixMilli() }
	}
	return &OrderBook{now: now, bids: newSide(true), asks: newSide(false), resting: map[string]*live{}, used: map[string]bool{}}
}

func reject(o Order, reason string) Result {
	qty := o.Qty
	if qty < 0 {
		qty = 0
	}
	return Result{ID: o.ID, Status: StatusRejected, Remaining: qty, Trades: []Trade{}, Reason: reason}
}

func crosses(taker *live, price int64) bool {
	if taker.typ == Market {
		return true
	}
	if taker.side == Buy {
		return price <= taker.price
	}
	return price >= taker.price
}

func fillable(taker *live, qty int64, opposite *bookSide) int64 {
	var total int64
	for _, price := range opposite.prices {
		if !crosses(taker, price) {
			break
		}
		for _, maker := range opposite.levels[price] {
			if maker.owner == taker.owner {
				return total
			}
			total += maker.remaining
			if total >= qty {
				return total
			}
		}
	}
	return total
}

// Place validates and matches an order, then rests any remainder of a GTC limit order.
func (b *OrderBook) Place(o Order) Result {
	tif := o.TIF
	if tif == "" {
		tif = GTC
	}
	if o.ID == "" || o.Owner == "" || (o.Side != Buy && o.Side != Sell) || (o.Type != Limit && o.Type != Market) ||
		(tif != GTC && tif != IOC && tif != FOK) || !isPositive(o.Qty) {
		return reject(o, ReasonInvalidOrder)
	}
	if o.Type == Limit && !isPositive(o.Price) {
		return reject(o, ReasonInvalidOrder)
	}
	if o.Type == Market && o.Price != 0 {
		return reject(o, ReasonInvalidOrder)
	}
	if b.used[o.ID] {
		return reject(o, ReasonDuplicateID)
	}
	b.used[o.ID] = true

	taker := &live{id: o.ID, owner: o.Owner, side: o.Side, typ: o.Type, price: o.Price, remaining: o.Qty}
	opposite := b.asks
	if o.Side == Sell {
		opposite = b.bids
	}
	if tif == FOK && fillable(taker, o.Qty, opposite) < o.Qty {
		return reject(o, ReasonFOKUnfillable)
	}

	trades := []Trade{}
	selfTrade := false
	for taker.remaining > 0 {
		bestPrice, ok := opposite.best()
		if !ok || !crosses(taker, bestPrice) {
			break
		}
		queue := opposite.levels[bestPrice]
		maker := queue[0]
		if maker.owner == taker.owner {
			selfTrade = true
			break
		}
		quantity := min(taker.remaining, maker.remaining)
		taker.remaining -= quantity
		maker.remaining -= quantity
		buy, sell := taker, maker
		if o.Side == Sell {
			buy, sell = maker, taker
		}
		b.tradeSeq++
		trades = append(trades, Trade{
			Seq: b.tradeSeq, Time: b.now(), Price: bestPrice, Qty: quantity,
			MakerID: maker.id, TakerID: taker.id, BuyID: buy.id, SellID: sell.id,
			MakerOwner: maker.owner, TakerOwner: taker.owner,
		})
		if maker.remaining == 0 {
			queue[0] = nil
			queue = queue[1:]
			delete(b.resting, maker.id)
			if len(queue) == 0 {
				opposite.dropLevel(bestPrice)
			} else {
				opposite.levels[bestPrice] = queue
			}
		}
	}

	res := Result{ID: o.ID, Status: StatusFilled, Filled: o.Qty - taker.remaining, Remaining: taker.remaining, Trades: trades}
	switch {
	case taker.remaining == 0:
	case selfTrade:
		res.Status, res.Reason = StatusCancelled, ReasonSelfTrade
	case o.Type == Market || tif != GTC:
		res.Status = StatusCancelled
	default:
		if o.Side == Buy {
			b.bids.add(taker)
		} else {
			b.asks.add(taker)
		}
		b.resting[o.ID] = taker
		res.Status = StatusResting
	}
	return res
}

// Cancel removes a resting order. It reports whether the order was resting.
func (b *OrderBook) Cancel(id string) bool {
	o, ok := b.resting[id]
	if !ok {
		return false
	}
	if o.side == Buy {
		b.bids.remove(o)
	} else {
		b.asks.remove(o)
	}
	delete(b.resting, id)
	return true
}

// Order returns a resting order, if there is one with that id.
func (b *OrderBook) Order(id string) (RestingOrder, bool) {
	o, ok := b.resting[id]
	if !ok {
		return RestingOrder{}, false
	}
	return RestingOrder{ID: o.id, Owner: o.owner, Side: o.side, Price: o.price, Remaining: o.remaining}, true
}

// Best returns the best bid and ask prices.
func (b *OrderBook) Best() Best {
	var out Best
	if p, ok := b.bids.best(); ok {
		out.Bid = &p
	}
	if p, ok := b.asks.best(); ok {
		out.Ask = &p
	}
	return out
}

// Depth returns up to levels price levels per side, best first, with quantities aggregated per price.
func (b *OrderBook) Depth(levels int) Depth {
	side := func(s *bookSide) []Level {
		out := []Level{}
		for _, price := range s.prices {
			if len(out) >= levels {
				break
			}
			var qty int64
			queue := s.levels[price]
			for _, o := range queue {
				qty += o.remaining
			}
			out = append(out, Level{Price: price, Qty: qty, Orders: len(queue)})
		}
		return out
	}
	return Depth{Bids: side(b.bids), Asks: side(b.asks)}
}

type account struct{ base, quote, lockedBase, lockedQuote int64 }

type info struct {
	owner, side string
	price       int64
}

// Exchange is a single market on top of an OrderBook. Money is the quote asset, shares the base asset.
// It is not safe for concurrent use.
type Exchange struct {
	Book     *OrderBook
	accounts map[string]*account
	orders   map[string]*info
	nextID   int
}

// NewExchange creates an exchange. now returns milliseconds; nil means the wall clock.
func NewExchange(now func() int64) *Exchange {
	return &Exchange{Book: NewOrderBook(now), accounts: map[string]*account{}, orders: map[string]*info{}, nextID: 1}
}

func (e *Exchange) account(owner string) *account {
	a, ok := e.accounts[owner]
	if !ok {
		a = &account{}
		e.accounts[owner] = a
	}
	return a
}

func (e *Exchange) unlock(in *info, remaining int64) {
	a := e.account(in.owner)
	if in.side == Buy {
		a.lockedQuote -= in.price * remaining
		a.quote += in.price * remaining
	} else {
		a.lockedBase -= remaining
		a.base += remaining
	}
}

func (e *Exchange) settle(t Trade) {
	buy, sell := e.orders[t.BuyID], e.orders[t.SellID]
	buyer, seller := e.account(buy.owner), e.account(sell.owner)
	buyer.lockedQuote -= buy.price * t.Qty
	buyer.quote += (buy.price - t.Price) * t.Qty // price improvement refund
	buyer.base += t.Qty
	seller.lockedBase -= t.Qty
	seller.quote += t.Price * t.Qty
}

// Deposit adds funds. asset is AssetBase or AssetQuote; amount must be a positive integer.
func (e *Exchange) Deposit(owner, asset string, amount int64) error {
	if asset != AssetBase && asset != AssetQuote {
		return ErrInvalidAsset
	}
	if !isPositive(amount) {
		return ErrInvalidAmount
	}
	a := e.account(owner)
	if asset == AssetBase {
		a.base += amount
	} else {
		a.quote += amount
	}
	return nil
}

// Balances returns the holdings of owner (zeros for an unknown owner).
func (e *Exchange) Balances(owner string) Balances {
	a := e.account(owner)
	return Balances{Base: Balance{a.base, a.lockedBase}, Quote: Balance{a.quote, a.lockedQuote}}
}

// PlaceOrder places a limit order with an id generated by the exchange ("o1", "o2", ...).
func (e *Exchange) PlaceOrder(o ExchangeOrder) Result {
	id := "o" + strconv.Itoa(e.nextID)
	e.nextID++
	qty := max(o.Qty, 0)
	rejected := func(reason string) Result {
		return Result{ID: id, Status: StatusRejected, Remaining: qty, Trades: []Trade{}, Reason: reason}
	}
	if !isPositive(o.Price) || !isPositive(o.Qty) || (o.Side != Buy && o.Side != Sell) {
		return rejected(ReasonInvalidOrder)
	}
	a := e.account(o.Owner)
	need, have := o.Qty, a.base
	if o.Side == Buy {
		need, have = o.Price*o.Qty, a.quote
	}
	if have < need {
		return rejected(ReasonInsufficientFunds)
	}
	if o.Side == Buy {
		a.quote -= need
		a.lockedQuote += need
	} else {
		a.base -= need
		a.lockedBase += need
	}
	in := &info{owner: o.Owner, side: o.Side, price: o.Price}
	e.orders[id] = in

	res := e.Book.Place(Order{ID: id, Owner: o.Owner, Side: o.Side, Type: Limit, Price: o.Price, Qty: o.Qty, TIF: o.TIF})
	if res.Status == StatusRejected {
		e.unlock(in, o.Qty)
		delete(e.orders, id)
		return res
	}
	for _, t := range res.Trades {
		e.settle(t)
	}
	if res.Status != StatusResting {
		e.unlock(in, res.Remaining)
	}
	for _, t := range res.Trades {
		if _, ok := e.orders[t.MakerID]; ok {
			if _, still := e.Book.Order(t.MakerID); !still {
				delete(e.orders, t.MakerID)
			}
		}
	}
	if res.Status != StatusResting {
		delete(e.orders, id)
	}
	return res
}

// CancelOrder cancels a resting order owned by owner and unlocks its funds.
func (e *Exchange) CancelOrder(owner, id string) bool {
	in, ok := e.orders[id]
	if !ok {
		return false
	}
	liveOrder, resting := e.Book.Order(id)
	if !resting || in.owner != owner {
		return false
	}
	e.Book.Cancel(id)
	e.unlock(in, liveOrder.Remaining)
	delete(e.orders, id)
	return true
}

// Totals sums available plus locked funds over all owners.
func (e *Exchange) Totals() Totals {
	var t Totals
	for _, a := range e.accounts {
		t.Base += a.base + a.lockedBase
		t.Quote += a.quote + a.lockedQuote
	}
	return t
}

// OHLCV groups trades into candles of intervalMs, sorted by start. Trades are ordered by (Time, Seq).
func OHLCV(trades []Trade, intervalMs int64) ([]Candle, error) {
	if !isPositive(intervalMs) {
		return nil, ErrInvalidInterval
	}
	sorted := append([]Trade(nil), trades...)
	sort.SliceStable(sorted, func(i, j int) bool {
		if sorted[i].Time != sorted[j].Time {
			return sorted[i].Time < sorted[j].Time
		}
		return sorted[i].Seq < sorted[j].Seq
	})
	candles := []Candle{}
	for _, t := range sorted {
		start := t.Time / intervalMs * intervalMs
		if t.Time < 0 && t.Time%intervalMs != 0 {
			start -= intervalMs // floor, not truncation
		}
		if n := len(candles); n > 0 && candles[n-1].Start == start {
			c := &candles[n-1]
			c.High = max(c.High, t.Price)
			c.Low = min(c.Low, t.Price)
			c.Close = t.Price
			c.Volume += t.Qty
			c.Trades++
			continue
		}
		candles = append(candles, Candle{Start: start, Open: t.Price, High: t.Price, Low: t.Price, Close: t.Price, Volume: t.Qty, Trades: 1})
	}
	return candles, nil
}
