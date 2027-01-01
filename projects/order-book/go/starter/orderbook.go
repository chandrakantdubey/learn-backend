// Package orderbook is a stock exchange core: a price-time priority matching
// engine, a settlement layer that locks funds, and a candle aggregator.
package orderbook

import "errors"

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

// OrderBook is a matching engine for one symbol. It is not safe for concurrent use.
type OrderBook struct {
	now func() int64 // milliseconds; nil means the wall clock
}

// NewOrderBook creates an empty book. now returns milliseconds; nil means the wall clock.
func NewOrderBook(now func() int64) *OrderBook {
	return &OrderBook{now: now}
}

// Place validates and matches an order, then rests any remainder of a GTC limit order.
func (b *OrderBook) Place(o Order) Result {
	panic("TODO: Place")
}

// Cancel removes a resting order. It reports whether the order was resting.
func (b *OrderBook) Cancel(id string) bool {
	panic("TODO: Cancel")
}

// Order returns a resting order, if there is one with that id.
func (b *OrderBook) Order(id string) (RestingOrder, bool) {
	panic("TODO: Order")
}

// Best returns the best bid and ask prices.
func (b *OrderBook) Best() Best {
	panic("TODO: Best")
}

// Depth returns up to levels price levels per side, best first, with quantities aggregated per price.
func (b *OrderBook) Depth(levels int) Depth {
	panic("TODO: Depth")
}

// Exchange is a single market on top of an OrderBook. Money is the quote asset, shares the base asset.
// It is not safe for concurrent use.
type Exchange struct {
	Book *OrderBook
}

// NewExchange creates an exchange. now returns milliseconds; nil means the wall clock.
func NewExchange(now func() int64) *Exchange {
	return &Exchange{Book: NewOrderBook(now)}
}

// Deposit adds funds. asset is AssetBase or AssetQuote; amount must be a positive integer.
// It returns ErrInvalidAsset or ErrInvalidAmount.
func (e *Exchange) Deposit(owner, asset string, amount int64) error {
	panic("TODO: Deposit")
}

// Balances returns the holdings of owner (zeros for an unknown owner).
func (e *Exchange) Balances(owner string) Balances {
	panic("TODO: Balances")
}

// PlaceOrder places a limit order with an id generated by the exchange ("o1", "o2", ...).
func (e *Exchange) PlaceOrder(o ExchangeOrder) Result {
	panic("TODO: PlaceOrder")
}

// CancelOrder cancels a resting order owned by owner and unlocks its funds.
func (e *Exchange) CancelOrder(owner, id string) bool {
	panic("TODO: CancelOrder")
}

// Totals sums available plus locked funds over all owners.
func (e *Exchange) Totals() Totals {
	panic("TODO: Totals")
}

// OHLCV groups trades into candles of intervalMs, sorted by start. Trades are ordered by (Time, Seq).
// It returns ErrInvalidInterval unless intervalMs is a positive integer.
func OHLCV(trades []Trade, intervalMs int64) ([]Candle, error) {
	panic("TODO: OHLCV")
}
