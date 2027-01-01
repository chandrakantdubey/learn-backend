"""Stock exchange: order book, matching engine, settlement and candles."""

from __future__ import annotations

import time
from bisect import bisect_left
from collections import deque
from dataclasses import dataclass, field, replace
from typing import Any, Callable, Optional

MAX_SAFE_INTEGER = 2**53 - 1

# Order sides, types and time in force.
BUY = "buy"
SELL = "sell"
LIMIT = "limit"
MARKET = "market"
GTC = "GTC"
IOC = "IOC"
FOK = "FOK"

# Result statuses.
FILLED = "filled"
RESTING = "resting"
CANCELLED = "cancelled"
REJECTED = "rejected"

# Result reasons.
INVALID_ORDER = "invalid_order"
DUPLICATE_ID = "duplicate_id"
FOK_UNFILLABLE = "fok_unfillable"
SELF_TRADE = "self_trade"
INSUFFICIENT_FUNDS = "insufficient_funds"


def _wall_clock() -> int:
    return int(time.time() * 1000)


def _is_positive_int(n: Any) -> bool:
    return isinstance(n, int) and not isinstance(n, bool) and 0 < n <= MAX_SAFE_INTEGER


@dataclass
class Order:
    id: Any
    owner: Any
    side: Any
    type: Any
    price: Any = None  # ticks; None for market orders
    qty: Any = 0
    tif: Any = GTC  # None means GTC


@dataclass(frozen=True)
class Trade:
    seq: int
    time: int
    price: int
    qty: int
    maker_id: str = ""
    taker_id: str = ""
    buy_id: str = ""
    sell_id: str = ""
    maker_owner: str = ""
    taker_owner: str = ""


@dataclass
class PlaceResult:
    id: Any
    status: str
    filled: int
    remaining: int
    trades: list[Trade] = field(default_factory=list)
    reason: Optional[str] = None


@dataclass(frozen=True)
class RestingOrder:
    id: str
    owner: str
    side: str
    price: int
    remaining: int


@dataclass(frozen=True)
class Level:
    price: int
    qty: int
    orders: int


@dataclass(frozen=True)
class Depth:
    bids: list[Level]
    asks: list[Level]


@dataclass(frozen=True)
class Best:
    bid: Optional[int]
    ask: Optional[int]


@dataclass(frozen=True)
class Balance:
    available: int
    locked: int


@dataclass(frozen=True)
class Balances:
    base: Balance
    quote: Balance


@dataclass(frozen=True)
class Totals:
    base: int
    quote: int


@dataclass(frozen=True)
class Candle:
    start: int
    open: int
    high: int
    low: int
    close: int
    volume: int
    trades: int


class _Live:
    """A resting order. It is mutated as it fills."""

    __slots__ = ("id", "owner", "side", "type", "price", "qty", "remaining")

    def __init__(self, id, owner, side, type, price, qty):
        self.id = id
        self.owner = owner
        self.side = side
        self.type = type
        self.price = price
        self.qty = qty
        self.remaining = qty


class _Side:
    def __init__(self, is_bid: bool):
        self.is_bid = is_bid
        self.levels: dict[int, deque] = {}
        self.keys: list[int] = []  # ascending; key = -price for bids, so keys[0] is the best

    def key(self, price: int) -> int:
        return -price if self.is_bid else price

    def best(self) -> Optional[int]:
        return self.key(self.keys[0]) if self.keys else None

    def prices(self):
        """Prices, best first."""
        return [self.key(k) for k in self.keys]

    def add(self, order: _Live) -> None:
        queue = self.levels.get(order.price)
        if queue is None:
            queue = self.levels[order.price] = deque()
            self.keys.insert(bisect_left(self.keys, self.key(order.price)), self.key(order.price))
        queue.append(order)

    def remove(self, order: _Live) -> None:
        queue = self.levels[order.price]
        queue.remove(order)
        if not queue:
            self.drop_level(order.price)

    def drop_level(self, price: int) -> None:
        del self.levels[price]
        k = self.key(price)
        del self.keys[bisect_left(self.keys, k)]


class OrderBook:
    def __init__(self, now: Optional[Callable[[], int]] = None):
        self._now = now or _wall_clock
        self._bids = _Side(True)
        self._asks = _Side(False)
        self._resting: dict[str, _Live] = {}
        self._used: set[str] = set()
        self._trade_seq = 0

    @staticmethod
    def _reject(order: Order, reason: str) -> PlaceResult:
        qty = order.qty if isinstance(order.qty, int) and not isinstance(order.qty, bool) else 0
        return PlaceResult(order.id, REJECTED, 0, qty, [], reason)

    @staticmethod
    def _crosses(taker: _Live, price: int) -> bool:
        if taker.type == MARKET:
            return True
        return price <= taker.price if taker.side == BUY else price >= taker.price

    def _fillable(self, taker: _Live, opposite: _Side) -> int:
        total = 0
        for price in opposite.prices():
            if not self._crosses(taker, price):
                break
            for maker in opposite.levels[price]:
                if maker.owner == taker.owner:
                    return total
                total += maker.remaining
                if total >= taker.qty:
                    return total
        return total

    def place(self, order: Order) -> PlaceResult:
        tif = GTC if order.tif is None else order.tif
        if (
            not isinstance(order.id, str) or order.id == ""
            or not isinstance(order.owner, str) or order.owner == ""
            or order.side not in (BUY, SELL)
            or order.type not in (LIMIT, MARKET)
            or tif not in (GTC, IOC, FOK)
            or not _is_positive_int(order.qty)
        ):
            return self._reject(order, INVALID_ORDER)
        if order.type == LIMIT and not _is_positive_int(order.price):
            return self._reject(order, INVALID_ORDER)
        if order.type == MARKET and order.price is not None:
            return self._reject(order, INVALID_ORDER)
        if order.id in self._used:
            return self._reject(order, DUPLICATE_ID)
        self._used.add(order.id)

        taker = _Live(order.id, order.owner, order.side, order.type, order.price, order.qty)
        opposite = self._asks if order.side == BUY else self._bids
        if tif == FOK and self._fillable(taker, opposite) < order.qty:
            return self._reject(order, FOK_UNFILLABLE)

        trades: list[Trade] = []
        self_trade = False
        while taker.remaining > 0:
            best_price = opposite.best()
            if best_price is None or not self._crosses(taker, best_price):
                break
            queue = opposite.levels[best_price]
            maker = queue[0]
            if maker.owner == taker.owner:
                self_trade = True
                break
            quantity = min(taker.remaining, maker.remaining)
            taker.remaining -= quantity
            maker.remaining -= quantity
            buy, sell = (taker, maker) if order.side == BUY else (maker, taker)
            self._trade_seq += 1
            trades.append(Trade(
                seq=self._trade_seq, time=self._now(), price=best_price, qty=quantity,
                maker_id=maker.id, taker_id=taker.id, buy_id=buy.id, sell_id=sell.id,
                maker_owner=maker.owner, taker_owner=taker.owner,
            ))
            if maker.remaining == 0:
                queue.popleft()
                del self._resting[maker.id]
                if not queue:
                    opposite.drop_level(best_price)

        result = PlaceResult(order.id, FILLED, order.qty - taker.remaining, taker.remaining, trades)
        if taker.remaining == 0:
            return result
        if self_trade:
            result.status, result.reason = CANCELLED, SELF_TRADE
            return result
        if order.type == MARKET or tif != GTC:
            result.status = CANCELLED
            return result
        (self._bids if order.side == BUY else self._asks).add(taker)
        self._resting[order.id] = taker
        result.status = RESTING
        return result

    def cancel(self, id: str) -> bool:
        order = self._resting.get(id)
        if order is None:
            return False
        (self._bids if order.side == BUY else self._asks).remove(order)
        del self._resting[id]
        return True

    def order(self, id: str) -> Optional[RestingOrder]:
        o = self._resting.get(id)
        if o is None:
            return None
        return RestingOrder(o.id, o.owner, o.side, o.price, o.remaining)

    def best(self) -> Best:
        return Best(self._bids.best(), self._asks.best())

    def depth(self, levels: int = 5) -> Depth:
        def side(s: _Side) -> list[Level]:
            out = []
            for price in s.prices()[: max(levels, 0)]:
                queue = s.levels[price]
                out.append(Level(price, sum(o.remaining for o in queue), len(queue)))
            return out

        return Depth(side(self._bids), side(self._asks))


class _Account:
    __slots__ = ("base", "quote", "locked_base", "locked_quote")

    def __init__(self):
        self.base = 0
        self.quote = 0
        self.locked_base = 0
        self.locked_quote = 0


@dataclass
class _Info:
    owner: str
    side: str
    price: int


class Exchange:
    def __init__(self, now: Optional[Callable[[], int]] = None):
        self.book = OrderBook(now)
        self._accounts: dict[str, _Account] = {}
        self._orders: dict[str, _Info] = {}
        self._next_id = 1

    def _account(self, owner: str) -> _Account:
        acct = self._accounts.get(owner)
        if acct is None:
            acct = self._accounts[owner] = _Account()
        return acct

    def _unlock(self, info: _Info, remaining: int) -> None:
        acct = self._account(info.owner)
        if info.side == BUY:
            acct.locked_quote -= info.price * remaining
            acct.quote += info.price * remaining
        else:
            acct.locked_base -= remaining
            acct.base += remaining

    def _settle(self, trade: Trade) -> None:
        buy = self._orders[trade.buy_id]
        sell = self._orders[trade.sell_id]
        buyer = self._account(buy.owner)
        seller = self._account(sell.owner)
        buyer.locked_quote -= buy.price * trade.qty
        buyer.quote += (buy.price - trade.price) * trade.qty  # price improvement refund
        buyer.base += trade.qty
        seller.locked_base -= trade.qty
        seller.quote += trade.price * trade.qty

    def deposit(self, owner: str, asset: str, amount: int) -> None:
        if asset not in ("base", "quote"):
            raise ValueError("asset must be base or quote")
        if not _is_positive_int(amount):
            raise ValueError("amount must be a positive integer")
        acct = self._account(owner)
        setattr(acct, asset, getattr(acct, asset) + amount)

    def balances(self, owner: str) -> Balances:
        a = self._account(owner)
        return Balances(Balance(a.base, a.locked_base), Balance(a.quote, a.locked_quote))

    def place_order(self, owner: str, side: str, price: int, qty: int, tif: str = GTC) -> PlaceResult:
        id = f"o{self._next_id}"
        self._next_id += 1
        qty_out = qty if isinstance(qty, int) and not isinstance(qty, bool) else 0
        if not (_is_positive_int(price) and _is_positive_int(qty) and side in (BUY, SELL)):
            return PlaceResult(id, REJECTED, 0, qty_out, [], INVALID_ORDER)
        acct = self._account(owner)
        need = price * qty if side == BUY else qty
        have = acct.quote if side == BUY else acct.base
        if have < need:
            return PlaceResult(id, REJECTED, 0, qty_out, [], INSUFFICIENT_FUNDS)
        if side == BUY:
            acct.quote -= need
            acct.locked_quote += need
        else:
            acct.base -= need
            acct.locked_base += need
        info = _Info(owner, side, price)
        self._orders[id] = info

        result = self.book.place(Order(id, owner, side, LIMIT, price, qty, tif))
        if result.status == REJECTED:
            self._unlock(info, qty)
            del self._orders[id]
            return result
        for trade in result.trades:
            self._settle(trade)
        if result.status != RESTING:
            self._unlock(info, result.remaining)
        for trade in result.trades:
            if trade.maker_id in self._orders and self.book.order(trade.maker_id) is None:
                del self._orders[trade.maker_id]
        if result.status != RESTING:
            del self._orders[id]
        return result

    def cancel_order(self, owner: str, id: str) -> bool:
        info = self._orders.get(id)
        live = self.book.order(id)
        if info is None or live is None or info.owner != owner:
            return False
        self.book.cancel(id)
        self._unlock(info, live.remaining)
        del self._orders[id]
        return True

    def totals(self) -> Totals:
        base = quote = 0
        for a in self._accounts.values():
            base += a.base + a.locked_base
            quote += a.quote + a.locked_quote
        return Totals(base, quote)


def ohlcv(trades: list[Trade], interval_ms: int) -> list[Candle]:
    if not _is_positive_int(interval_ms):
        raise ValueError("interval_ms must be a positive integer")
    candles: dict[int, Candle] = {}
    for t in sorted(trades, key=lambda t: (t.time, t.seq)):
        start = t.time // interval_ms * interval_ms
        c = candles.get(start)
        if c is None:
            candles[start] = Candle(start, t.price, t.price, t.price, t.price, t.qty, 1)
        else:
            candles[start] = replace(
                c, high=max(c.high, t.price), low=min(c.low, t.price), close=t.price,
                volume=c.volume + t.qty, trades=c.trades + 1,
            )
    return [candles[s] for s in sorted(candles)]
