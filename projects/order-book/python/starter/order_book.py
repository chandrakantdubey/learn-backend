"""Stock exchange: order book, matching engine, settlement and candles."""

from __future__ import annotations

import time
from dataclasses import dataclass, field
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


class OrderBook:
    """Price-time priority matching engine. `now` returns milliseconds (default: wall clock)."""

    def __init__(self, now: Optional[Callable[[], int]] = None):
        self._now = now or _wall_clock

    def place(self, order: Order) -> PlaceResult:
        raise NotImplementedError("TODO: place")

    def cancel(self, id: str) -> bool:
        raise NotImplementedError("TODO: cancel")

    def order(self, id: str) -> Optional[RestingOrder]:
        raise NotImplementedError("TODO: order")

    def best(self) -> Best:
        raise NotImplementedError("TODO: best")

    def depth(self, levels: int = 5) -> Depth:
        raise NotImplementedError("TODO: depth")


class Exchange:
    """One market: money is the quote asset, shares the base asset."""

    def __init__(self, now: Optional[Callable[[], int]] = None):
        self.book = OrderBook(now)

    def deposit(self, owner: str, asset: str, amount: int) -> None:
        raise NotImplementedError("TODO: deposit")

    def balances(self, owner: str) -> Balances:
        raise NotImplementedError("TODO: balances")

    def place_order(self, owner: str, side: str, price: int, qty: int, tif: str = GTC) -> PlaceResult:
        raise NotImplementedError("TODO: place_order")

    def cancel_order(self, owner: str, id: str) -> bool:
        raise NotImplementedError("TODO: cancel_order")

    def totals(self) -> Totals:
        raise NotImplementedError("TODO: totals")


def ohlcv(trades: list[Trade], interval_ms: int) -> list[Candle]:
    raise NotImplementedError("TODO: ohlcv")
