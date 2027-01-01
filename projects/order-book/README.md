# Stock exchange: order book and matching engine

Build the core of an exchange: an **order book** that matches buyers and sellers by price-time priority, an **exchange** layer that locks and settles money so balances can never go negative, and a **candlestick** aggregator for market data. Everything is integers: prices are in ticks (for example cents), quantities are whole units. Floating point has no place in a ledger.

## Background

A **limit order** says "buy at most N units at price P or better" (or "sell at P or better"). A **market order** says "trade now at whatever the book offers". Orders that cannot trade immediately *rest* in the book.

The book has two sides. **Bids** are resting buy orders, best (highest) price first. **Asks** are resting sell orders, best (lowest) first. An incoming order (the *taker*) matches against the opposite side while prices cross: a buy crosses an ask when `buyPrice >= askPrice`.

**Price-time priority.** Better price first. At the same price, the order that arrived first goes first (FIFO queue per price level). A trade executes at the **resting** (maker) order's price, so a taker with a generous limit gets *price improvement*.

**Time in force.**

| Value | Meaning |
|---|---|
| `GTC` | good till cancelled: any unfilled remainder rests in the book |
| `IOC` | immediate or cancel: trade what you can now, cancel the rest |
| `FOK` | fill or kill: trade the entire quantity now or do nothing at all |

A market order behaves like `IOC` with no price limit.

**Self-trade prevention.** One owner must not trade with themselves (wash trades distort the market and are illegal in most venues). Rule here: when the best opposing order belongs to the taker's owner, matching stops and the taker's unfilled remainder is cancelled. The resting order stays untouched.

**Funds.** To place a buy limit order of `qty` at `price`, the exchange locks `price * qty` of the quote asset (money). To place a sell order it locks `qty` of the base asset (shares). Trades move locked funds to the counterparty. If a buy trades at a better price than its limit, the difference is refunded. Cancelling or finishing an order unlocks what remains. Total money and total shares in the system never change except through deposits.

*Figure: an incoming order matches against the best price on the other side first, oldest order first at each price, and whatever is left rests in the book.*

```mermaid
flowchart TD
    O["buy 100 @ 10.05"] --> M{"best ask <= 10.05?"}
    M -- "yes" --> F["fill against the oldest order<br>at the best ask"]
    F --> LEFT{"quantity left?"}
    LEFT -- "yes" --> M
    LEFT -- "no" --> DONE["fully filled"]
    M -- "no" --> REST["rest the remainder<br>on the bid side at 10.05"]
```

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- order-book`).

### 1. `createOrderBook({ now = Date.now })`

`place({ id, owner, side, type, price, qty, tif = 'GTC' })`, `side` is `'buy' | 'sell'`, `type` is `'limit' | 'market'`. Returns:

```js
{ id, status, filled, remaining, trades, reason? }
```

- `status`: `'filled'` (nothing left), `'resting'` (remainder is in the book; `filled` may be 0 or more), `'cancelled'` (the remainder was cancelled; `filled` may be more than 0), `'rejected'` (invalid or unfillable FOK; nothing happened).
- `remaining` is the unfilled quantity. `trades` is the list created by this order, in order.
- `reason` for `'rejected'`: `'invalid_order'` (not a string `id`/`owner`, bad side/type/tif, `qty` or limit `price` not a positive safe integer, a market order with a `price`), `'duplicate_id'` (an id that was ever used before), `'fok_unfillable'`. For a self-trade stop, `status` is `'cancelled'` with `reason: 'self_trade'`.
- Market orders and `IOC` never rest. A `FOK` order is checked before any trade: if the full quantity cannot be filled (counting a self-trade stop as "cannot fill beyond this point") reject it and change nothing.
- Each trade: `{ seq, time, price, qty, makerId, takerId, buyId, sellId, makerOwner, takerOwner }`. `seq` is a book-wide counter starting at 1; `time` is `now()`.

Other methods: `cancel(id)` returns `true` if the order was resting (and removes it), else `false`. `order(id)` returns `{ id, owner, side, price, remaining }` for a resting order or `undefined`. `best()` returns `{ bid, ask }` (price or `null`). `depth(levels = 5)` returns `{ bids: [{ price, qty, orders }], asks: [...] }`, best first, quantities aggregated per price.

The engine should handle 20,000 orders in well under 2 seconds: keep prices sorted and a FIFO queue per level, do not re-sort the whole book per order.

### 2. `createExchange({ now })`

A single market. Money is the quote asset, shares the base asset.

- `deposit(owner, asset, amount)` with `asset` `'base'` or `'quote'` (positive integer or `RangeError`).
- `balances(owner)` returns `{ base: { available, locked }, quote: { available, locked } }` (zeros for unknown owners).
- `placeOrder({ owner, side, price, qty, tif = 'GTC' })` places a limit order with an exchange-generated id (`o1`, `o2`, ...). Returns the book result plus `id`. If the owner lacks funds, return `{ status: 'rejected', reason: 'insufficient_funds', id, filled: 0, remaining: qty, trades: [] }` and change nothing. Otherwise lock, match, settle each trade, and unlock whatever is no longer needed.
- `cancelOrder(owner, id)` returns `true` if it was resting **and owned by `owner`**, else `false`; it unlocks the funds.
- `book` is the underlying order book (for `depth()`).
- `totals()` returns `{ base, quote }`: the sum of available plus locked over all owners. It must equal total deposits at all times.

### 3. `ohlcv(trades, intervalMs)`

Group trades into candles by `floor(time / intervalMs) * intervalMs`. Each candle is `{ start, open, high, low, close, volume, trades }`. Open and close are by `(time, seq)` order, even if the input is shuffled. Intervals without trades produce no candle. Candles are sorted by `start`. `intervalMs` must be a positive integer (`RangeError`).

## Tips

- Keep per-side `Map<price, order[]>` plus a sorted array of prices (binary search to insert). Remove a price when its queue empties.
- Write the matching loop once and use it for both sides by comparing prices through a function.
- A resting order is mutated as it fills; trades should copy the numbers.
- Settlement belongs in one function that takes a trade and moves four numbers. Property-test it: generate random orders and assert the conservation invariant after each one.

## Stretch goals

Stop and stop-limit orders, order amendments that keep or lose time priority, an `iceberg` order, multiple symbols, a market-data feed over WebSocket (reuse the websocket-server project), a market-maker bot that quotes around the midpoint, fees.
