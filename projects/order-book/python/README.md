# Stock exchange in Python

Specification: [../README.md](../README.md). The specification writes the API in JavaScript names; this page gives the Python API.

```bash
npm run project -- order-book --lang python              # test your starter
npm run project -- order-book --lang python --reference  # test the reference
```

Edit `starter/order_book.py`. The dataclasses, constants and helpers are provided. Implement the methods of `OrderBook` and `Exchange` and the function `ohlcv`, which currently raise `NotImplementedError`.

## API

| Specification (JavaScript) | Python |
|---|---|
| `createOrderBook({ now })` | `OrderBook(now=None)`. `now` returns milliseconds; the default is the wall clock. |
| `place({ id, owner, side, type, price, qty, tif })` | `place(Order(id, owner, side, type, price=None, qty=0, tif="GTC")) -> PlaceResult` |
| `cancel(id)` | `cancel(id) -> bool` |
| `order(id)` | `order(id) -> RestingOrder \| None` |
| `best()` | `best() -> Best(bid, ask)`, each `int \| None` |
| `depth(levels = 5)` | `depth(levels=5) -> Depth(bids, asks)` with `Level(price, qty, orders)` |
| `createExchange({ now })` | `Exchange(now=None)`, with the attribute `book` |
| `deposit(owner, asset, amount)` | `deposit(owner, asset, amount)`; raises `ValueError` (JavaScript `RangeError`) |
| `balances(owner)` | `balances(owner) -> Balances(base, quote)` with `Balance(available, locked)` |
| `placeOrder({ owner, side, price, qty, tif })` | `place_order(owner, side, price, qty, tif="GTC") -> PlaceResult` |
| `cancelOrder(owner, id)` | `cancel_order(owner, id) -> bool` |
| `totals()` | `totals() -> Totals(base, quote)` |
| `ohlcv(trades, intervalMs)` | `ohlcv(trades, interval_ms) -> list[Candle]`; raises `ValueError` |

Dataclasses (snake_case versions of the JavaScript fields):

- `Order(id, owner, side, type, price=None, qty=0, tif="GTC")`. `tif=None` also means `GTC`. A market order has `price=None`.
- `Trade(seq, time, price, qty, maker_id, taker_id, buy_id, sell_id, maker_owner, taker_owner)` (frozen).
- `PlaceResult(id, status, filled, remaining, trades, reason=None)`.
- `RestingOrder(id, owner, side, price, remaining)`, `Candle(start, open, high, low, close, volume, trades)`.

Names are plain strings, also exported as constants: sides `BUY`, `SELL`; types `LIMIT`, `MARKET`; time in force `GTC`, `IOC`, `FOK`; statuses `FILLED`, `RESTING`, `CANCELLED`, `REJECTED`; reasons `INVALID_ORDER`, `DUPLICATE_ID`, `FOK_UNFILLABLE`, `SELF_TRADE`, `INSUFFICIENT_FUNDS`.

## Notes

- **Positive integers.** `_is_positive_int(n)` is provided: an `int` that is not a `bool`, with `0 < n <= 2**53 - 1`. Floats (even `10.0`), strings and `True` are invalid. The invalid-order tests pass such values on purpose, so `place` must not assume types.
- **Rejected results.** `remaining` is the submitted `qty` when it is an `int`, else `0`. `trades` is an empty list.
- **Sorted prices.** The reference keeps a sorted list with `bisect` and a `collections.deque` per price. Store bids with negated keys so that index 0 is the best price on both sides.
- **Timing.** The performance test is the only test that reads a real clock. Limit: 2 seconds for 20,000 orders.
- **Threads.** The classes are not thread-safe; the suite is single-threaded.
