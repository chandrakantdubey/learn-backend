# Stock exchange in Go

Specification: [../README.md](../README.md). The specification writes the API in JavaScript names; this page gives the Go API.

```bash
npm run project -- order-book --lang go              # test your starter
npm run project -- order-book --lang go --reference  # test the reference
```

Edit `starter/orderbook.go` (package `orderbook`). The types, constants and errors are provided. Implement the methods of `OrderBook` and `Exchange` and the function `OHLCV`, which currently panic with `TODO`.

## API

| Specification (JavaScript) | Go |
|---|---|
| `createOrderBook({ now })` | `NewOrderBook(now func() int64) *OrderBook`. `now` returns milliseconds; `nil` means the wall clock. |
| `place({ id, owner, side, type, price, qty, tif })` | `Place(Order) Result` |
| `cancel(id)` | `Cancel(id string) bool` |
| `order(id)` | `Order(id string) (RestingOrder, bool)` |
| `best()` | `Best() Best{Bid, Ask *int64}`; `nil` is JavaScript `null` |
| `depth(levels = 5)` | `Depth(levels int) Depth{Bids, Asks []Level}`; pass `DefaultDepth` (5) for the default |
| `createExchange({ now })` | `NewExchange(now func() int64) *Exchange`, with the field `Book *OrderBook` |
| `deposit(owner, asset, amount)` | `Deposit(owner, asset string, amount int64) error`: `ErrInvalidAsset` or `ErrInvalidAmount` (JavaScript `RangeError`) |
| `balances(owner)` | `Balances(owner string) Balances{Base, Quote Balance{Available, Locked}}` |
| `placeOrder({ owner, side, price, qty, tif })` | `PlaceOrder(ExchangeOrder) Result` |
| `cancelOrder(owner, id)` | `CancelOrder(owner, id string) bool` |
| `totals()` | `Totals() Totals{Base, Quote}` |
| `ohlcv(trades, intervalMs)` | `OHLCV(trades []Trade, intervalMs int64) ([]Candle, error)`: `ErrInvalidInterval` |

Structs:

- `Order{ID, Owner, Side, Type string; Price, Qty int64; TIF string}`. `Price` is `0` for a market order (a market order with a non-zero price is invalid). An empty `TIF` means `GTC`.
- `ExchangeOrder{Owner, Side string; Price, Qty int64; TIF string}`.
- `Trade{Seq, Time, Price, Qty int64; MakerID, TakerID, BuyID, SellID, MakerOwner, TakerOwner string}`.
- `Result{ID, Status string; Filled, Remaining int64; Trades []Trade; Reason string}`. `Reason` is empty when there is none.
- `RestingOrder{ID, Owner, Side string; Price, Remaining int64}`, `Level{Price, Qty int64; Orders int}`, `Candle{Start, Open, High, Low, Close, Volume int64; Trades int}`.

Constants: `Buy`, `Sell`, `Limit`, `Market`, `GTC`, `IOC`, `FOK`; `StatusFilled`, `StatusResting`, `StatusCancelled`, `StatusRejected`; `ReasonInvalidOrder`, `ReasonDuplicateID`, `ReasonFOKUnfillable`, `ReasonSelfTrade`, `ReasonInsufficientFunds`; `AssetBase`, `AssetQuote`; `MaxSafeInteger`.

## Notes

- **Types.** JavaScript checks that numbers are safe integers. In Go the fields are `int64`, so the checks reduce to `0 < n <= MaxSafeInteger`. `isPositive` is provided. A non-string `id` or a fractional price cannot be expressed in Go and is not tested.
- **Rejected results.** `Remaining` is the submitted `Qty` (0 if negative). `Trades` should be empty; the suite accepts nil or an empty slice, and nil or empty `Depth` slices.
- **Sorted prices.** Keep a `[]int64` of prices best first and find the position with `sort.Search`. Use a slice of `*order` per price for the FIFO queue.
- **Timing.** The performance test is the only test that reads a real clock. Limit: 2 seconds for 20,000 orders.
- **Concurrency.** The types are not safe for concurrent use; the suite is single-goroutine. `min` and `max` are built in since Go 1.21.
