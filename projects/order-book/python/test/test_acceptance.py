import os
import sys
import time
import unittest

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))

import order_book as m  # noqa: E402


def clock():
    return 1000


def limit(id, owner, side, price, qty, tif=None):
    return m.Order(id, owner, side, "limit", price, qty, tif)


def market(id, owner, side, qty):
    return m.Order(id, owner, side, "market", None, qty)


def summary(r):
    return [r.status, r.filled, r.remaining, [[x.price, x.qty] for x in r.trades]]


def lvl(price, qty, orders):
    return m.Level(price, qty, orders)


def lcg(seed):
    """Linear congruential generator, values in [0, 1)."""
    state = [seed]

    def rand():
        state[0] = (state[0] * 1664525 + 1013904223) & 0xFFFFFFFF
        return state[0] / 2**32

    return rand


# ------------------------------------------------------------------ order book

class OrderBookTest(unittest.TestCase):
    def test_limit_orders_that_do_not_cross_rest_and_show_up_in_depth(self):
        book = m.OrderBook(clock)
        self.assertEqual(summary(book.place(limit("b1", "a", "buy", 99, 10))), ["resting", 0, 10, []])
        book.place(limit("b2", "a", "buy", 99, 5))
        book.place(limit("b3", "a", "buy", 98, 7))
        book.place(limit("s1", "b", "sell", 101, 4))
        book.place(limit("s2", "b", "sell", 102, 6))
        self.assertEqual(book.best(), m.Best(99, 101))
        self.assertEqual(book.depth(), m.Depth(
            [lvl(99, 15, 2), lvl(98, 7, 1)],
            [lvl(101, 4, 1), lvl(102, 6, 1)],
        ))
        self.assertEqual(book.depth(1).bids, [lvl(99, 15, 2)])
        self.assertEqual(book.order("b3"), m.RestingOrder("b3", "a", "buy", 98, 7))

    def test_an_empty_book_reports_none_best_prices(self):
        book = m.OrderBook()
        self.assertEqual(book.best(), m.Best(None, None))
        self.assertEqual(book.depth(), m.Depth([], []))

    def test_a_crossing_order_trades_at_the_resting_price(self):
        book = m.OrderBook(clock)
        book.place(limit("s1", "seller", "sell", 100, 10))
        r = book.place(limit("b1", "buyer", "buy", 105, 4))
        self.assertEqual(summary(r), ["filled", 4, 0, [[100, 4]]])
        self.assertEqual(r.trades[0], m.Trade(
            seq=1, time=1000, price=100, qty=4, maker_id="s1", taker_id="b1", buy_id="b1", sell_id="s1",
            maker_owner="seller", taker_owner="buyer",
        ))
        self.assertEqual(book.order("s1").remaining, 6)

    def test_sell_takers_produce_the_same_trade_shape_with_sides_swapped(self):
        book = m.OrderBook(clock)
        book.place(limit("b1", "buyer", "buy", 100, 5))
        r = book.place(limit("s1", "seller", "sell", 95, 5))
        self.assertEqual(summary(r), ["filled", 5, 0, [[100, 5]]])
        t = r.trades[0]
        self.assertEqual([t.buy_id, t.sell_id, t.maker_id, t.taker_id], ["b1", "s1", "b1", "s1"])
        self.assertEqual(book.best(), m.Best(None, None))

    def test_partial_fill_the_remainder_of_a_gtc_order_rests(self):
        book = m.OrderBook()
        book.place(limit("s1", "x", "sell", 100, 3))
        r = book.place(limit("b1", "y", "buy", 100, 10))
        self.assertEqual(summary(r), ["resting", 3, 7, [[100, 3]]])
        self.assertEqual(book.order("b1").remaining, 7)
        self.assertEqual(book.best(), m.Best(100, None))

    def test_price_priority_better_prices_fill_first_regardless_of_arrival_time(self):
        book = m.OrderBook()
        book.place(limit("s_high", "a", "sell", 102, 5))
        book.place(limit("s_low", "b", "sell", 100, 5))
        book.place(limit("s_mid", "c", "sell", 101, 5))
        r = book.place(limit("b1", "z", "buy", 102, 12))
        self.assertEqual([[x.maker_id, x.price, x.qty] for x in r.trades],
                         [["s_low", 100, 5], ["s_mid", 101, 5], ["s_high", 102, 2]])

    def test_time_priority_equal_prices_fill_in_arrival_order(self):
        book = m.OrderBook()
        book.place(limit("first", "a", "sell", 100, 5))
        book.place(limit("second", "b", "sell", 100, 5))
        book.place(limit("third", "c", "sell", 100, 5))
        r = book.place(limit("b1", "z", "buy", 100, 7))
        self.assertEqual([[x.maker_id, x.qty] for x in r.trades], [["first", 5], ["second", 2]])
        self.assertEqual(book.order("second").remaining, 3)
        self.assertEqual(book.depth().asks, [lvl(100, 8, 2)])

    def test_a_partially_filled_maker_keeps_its_place_in_the_queue(self):
        book = m.OrderBook()
        book.place(limit("first", "a", "sell", 100, 10))
        book.place(limit("second", "b", "sell", 100, 10))
        book.place(limit("t1", "z", "buy", 100, 4))
        r = book.place(limit("t2", "z", "buy", 100, 8))
        self.assertEqual([[x.maker_id, x.qty] for x in r.trades], [["first", 6], ["second", 2]])

    def test_a_limit_that_does_not_reach_the_book_price_does_not_trade(self):
        book = m.OrderBook()
        book.place(limit("s1", "a", "sell", 100, 5))
        r = book.place(limit("b1", "b", "buy", 99, 5))
        self.assertEqual(summary(r), ["resting", 0, 5, []])
        self.assertEqual(book.best(), m.Best(99, 100))

    def test_market_orders_sweep_levels_and_never_rest(self):
        book = m.OrderBook()
        book.place(limit("s1", "a", "sell", 100, 3))
        book.place(limit("s2", "a", "sell", 105, 3))
        self.assertEqual(summary(book.place(market("m1", "b", "buy", 5))), ["filled", 5, 0, [[100, 3], [105, 2]]])
        self.assertEqual(summary(book.place(market("m2", "b", "buy", 10))), ["cancelled", 1, 9, [[105, 1]]])
        self.assertEqual(summary(book.place(market("m3", "b", "buy", 5))), ["cancelled", 0, 5, []])
        self.assertEqual(book.best(), m.Best(None, None))

    def test_ioc_trades_what_it_can_and_cancels_the_rest(self):
        book = m.OrderBook()
        book.place(limit("s1", "a", "sell", 100, 3))
        r = book.place(limit("b1", "b", "buy", 100, 10, "IOC"))
        self.assertEqual(summary(r), ["cancelled", 3, 7, [[100, 3]]])
        self.assertIsNone(book.order("b1"))
        self.assertEqual(summary(book.place(limit("b2", "b", "buy", 90, 1, "IOC"))), ["cancelled", 0, 1, []])

    def test_fok_fills_completely_across_levels_or_changes_nothing(self):
        book = m.OrderBook()
        book.place(limit("s1", "a", "sell", 100, 3))
        book.place(limit("s2", "a", "sell", 101, 3))
        before = book.depth()
        nope = book.place(limit("f1", "b", "buy", 101, 7, "FOK"))
        self.assertEqual(nope.status, "rejected")
        self.assertEqual(nope.reason, "fok_unfillable")
        self.assertEqual(nope.trades, [])
        self.assertEqual(book.depth(), before)
        limited = book.place(limit("f2", "b", "buy", 100, 4, "FOK"))
        self.assertEqual(limited.reason, "fok_unfillable")
        yes = book.place(limit("f3", "b", "buy", 101, 6, "FOK"))
        self.assertEqual(summary(yes), ["filled", 6, 0, [[100, 3], [101, 3]]])

    def test_self_trade_prevention_stops_at_the_owners_own_order_and_cancels_the_remainder(self):
        book = m.OrderBook()
        book.place(limit("mine", "x", "sell", 100, 5))
        book.place(limit("theirs", "y", "sell", 101, 5))
        r = book.place(limit("b1", "x", "buy", 105, 8))
        self.assertEqual(summary(r), ["cancelled", 0, 8, []])
        self.assertEqual(r.reason, "self_trade")
        self.assertEqual(book.order("mine").remaining, 5)
        self.assertIsNone(book.order("b1"))

        book2 = m.OrderBook()
        book2.place(limit("theirs", "y", "sell", 100, 2))
        book2.place(limit("mine", "x", "sell", 101, 5))
        r2 = book2.place(limit("b1", "x", "buy", 105, 8))
        self.assertEqual(summary(r2), ["cancelled", 2, 6, [[100, 2]]])
        self.assertEqual(r2.reason, "self_trade")
        self.assertEqual(book2.order("mine").remaining, 5)

    def test_fok_treats_a_self_trade_barrier_as_unfillable(self):
        book = m.OrderBook()
        book.place(limit("theirs", "y", "sell", 100, 2))
        book.place(limit("mine", "x", "sell", 101, 5))
        self.assertEqual(book.place(limit("f", "x", "buy", 105, 4, "FOK")).reason, "fok_unfillable")
        self.assertEqual(book.order("theirs").remaining, 2, "nothing may trade")

    def test_cancel_removes_a_resting_order_and_its_empty_price_level(self):
        book = m.OrderBook()
        book.place(limit("b1", "a", "buy", 99, 5))
        book.place(limit("b2", "a", "buy", 98, 5))
        self.assertIs(book.cancel("b1"), True)
        self.assertIs(book.cancel("b1"), False)
        self.assertIs(book.cancel("nope"), False)
        self.assertEqual(book.best(), m.Best(98, None))
        self.assertEqual(summary(book.place(limit("s1", "b", "sell", 90, 5))), ["filled", 5, 0, [[98, 5]]])

    def test_a_filled_maker_can_no_longer_be_cancelled(self):
        book = m.OrderBook()
        book.place(limit("s1", "a", "sell", 100, 1))
        book.place(limit("b1", "b", "buy", 100, 1))
        self.assertIs(book.cancel("s1"), False)

    def test_validation_rejected_orders_change_nothing(self):
        book = m.OrderBook()
        bad = [
            limit("x", "a", "buy", 0, 1), limit("x", "a", "buy", 1.5, 1), limit("x", "a", "buy", -1, 1),
            limit("x", "a", "buy", 10, 0), limit("x", "a", "buy", 10, 2.5),
            limit("x", "a", "buy", 10, 2**53), limit("x", "a", "hold", 10, 1),
            limit("x", "a", "buy", 10, 1, "DAY"),
            m.Order("x", "a", "buy", "stop", 10, 1), m.Order("x", "a", "buy", "limit", None, 1),
            m.Order("x", "a", "buy", "market", 10, 1), limit("", "a", "buy", 10, 1),
            limit("x", "", "buy", 10, 1), limit(5, "a", "buy", 10, 1),
            limit("x", "a", "buy", True, 1), limit("x", "a", "buy", 10, True), limit("x", "a", "buy", 10, "3"),
        ]
        for order in bad:
            r = book.place(order)
            self.assertEqual(r.status, "rejected", order)
            self.assertEqual(r.reason, "invalid_order", order)
            self.assertEqual(r.trades, [])
        self.assertEqual(book.depth(), m.Depth([], []))
        self.assertEqual(book.place(limit("x", "a", "buy", 10, 1)).status, "resting",
                         "the id was not consumed by rejected orders")

    def test_duplicate_ids_are_rejected_even_after_the_order_is_gone(self):
        book = m.OrderBook()
        book.place(limit("dup", "a", "sell", 100, 1))
        self.assertEqual(book.place(limit("dup", "b", "sell", 100, 1)).reason, "duplicate_id")
        book.place(limit("t", "b", "buy", 100, 1))
        self.assertEqual(book.place(limit("dup", "a", "sell", 100, 1)).reason, "duplicate_id")

    def test_trade_sequence_numbers_and_timestamps(self):
        ticks = iter(range(5, 1000))
        book = m.OrderBook(lambda: next(ticks))
        book.place(limit("s1", "a", "sell", 100, 1))
        book.place(limit("s2", "a", "sell", 100, 1))
        r = book.place(limit("b1", "b", "buy", 100, 2))
        self.assertEqual([[x.seq, x.time] for x in r.trades], [[1, 5], [2, 6]])
        r2 = book.place(limit("s3", "a", "sell", 100, 1))
        self.assertEqual(r2.trades, [])
        self.assertEqual(book.place(limit("b2", "b", "buy", 100, 1)).trades[0].seq, 3)

    def test_performance_20000_orders(self):
        book = m.OrderBook()
        rand = lcg(12345)
        start = time.perf_counter()
        for i in range(20_000):
            side = "buy" if rand() < 0.5 else "sell"
            price = 1000 + int(rand() * 200) - 100
            book.place(limit(f"o{i}", f"u{i % 50}", side, price, 1 + int(rand() * 10)))
        elapsed = (time.perf_counter() - start) * 1000
        self.assertLess(elapsed, 2000, f"took {round(elapsed)} ms")
        best = book.best()
        self.assertTrue(best.bid is None or best.ask is None or best.bid < best.ask, "the book must never be crossed")

    def test_the_book_is_never_crossed_after_random_activity(self):
        book = m.OrderBook()
        rand = lcg(99)
        for i in range(2000):
            owner = f"u{int(rand() * 5)}"
            side = "buy" if rand() < 0.5 else "sell"
            price = 90 + int(rand() * 20)
            qty = 1 + int(rand() * 5)
            book.place(limit(f"o{i}", owner, side, price, qty, ["GTC", "GTC", "IOC"][i % 3]))
            if i % 7 == 0:
                book.cancel(f"o{int(rand() * i)}")
            b = book.best()
            self.assertTrue(b.bid is None or b.ask is None or b.bid < b.ask, f"crossed at step {i}: {b.bid} / {b.ask}")


# ------------------------------------------------------------------ exchange

def market1():
    ex = m.Exchange(clock)
    ex.deposit("alice", "quote", 10_000)
    ex.deposit("bob", "base", 100)
    return ex


def bal(base_available, base_locked, quote_available, quote_locked):
    return m.Balances(m.Balance(base_available, base_locked), m.Balance(quote_available, quote_locked))


class ExchangeTest(unittest.TestCase):
    def test_deposits_and_balances(self):
        ex = market1()
        self.assertEqual(ex.balances("alice"), bal(0, 0, 10_000, 0))
        self.assertEqual(ex.balances("nobody"), bal(0, 0, 0, 0))
        self.assertEqual(ex.totals(), m.Totals(100, 10_000))
        for amount in (0, -5, 1.5, float("nan"), "10", True):
            with self.assertRaises(ValueError, msg=repr(amount)):
                ex.deposit("alice", "quote", amount)
        with self.assertRaises(ValueError):
            ex.deposit("alice", "gold", 5)
        self.assertEqual(ex.totals(), m.Totals(100, 10_000))

    def test_placing_an_order_locks_funds_and_cancelling_unlocks_them(self):
        ex = market1()
        r = ex.place_order("alice", "buy", 50, 10)
        self.assertEqual(r.status, "resting")
        self.assertRegex(r.id, r"^o\d+$")
        self.assertEqual(ex.balances("alice").quote, m.Balance(9500, 500))
        s = ex.place_order("bob", "sell", 60, 30)
        self.assertEqual(ex.balances("bob").base, m.Balance(70, 30))
        self.assertIs(ex.cancel_order("alice", r.id), True)
        self.assertIs(ex.cancel_order("alice", r.id), False)
        self.assertEqual(ex.balances("alice").quote, m.Balance(10_000, 0))
        self.assertIs(ex.cancel_order("alice", s.id), False, "only the owner can cancel")
        self.assertIs(ex.cancel_order("bob", s.id), True)
        self.assertEqual(ex.balances("bob").base, m.Balance(100, 0))

    def test_order_ids_are_o1_o2_and_so_on(self):
        ex = market1()
        ids = [ex.place_order("alice", "buy", 1, 1).id for _ in range(3)]
        self.assertEqual(ids, ["o1", "o2", "o3"])

    def test_insufficient_funds_are_rejected_without_side_effects(self):
        ex = market1()
        buy = ex.place_order("alice", "buy", 101, 100)
        self.assertEqual(buy.status, "rejected")
        self.assertEqual(buy.reason, "insufficient_funds")
        self.assertEqual((buy.filled, buy.remaining, buy.trades), (0, 100, []))
        sell = ex.place_order("bob", "sell", 10, 101)
        self.assertEqual(sell.reason, "insufficient_funds")
        stranger = ex.place_order("carol", "sell", 10, 1)
        self.assertEqual(stranger.reason, "insufficient_funds")
        self.assertEqual(ex.book.depth(), m.Depth([], []))
        self.assertEqual(ex.totals(), m.Totals(100, 10_000))
        self.assertEqual(ex.place_order("alice", "buy", 0, 1).status, "rejected")
        self.assertEqual(ex.balances("alice").quote, m.Balance(10_000, 0))

    def test_a_trade_settles_both_sides_and_refunds_the_buyers_price_improvement(self):
        ex = market1()
        ex.place_order("bob", "sell", 40, 10)
        r = ex.place_order("alice", "buy", 50, 10)
        self.assertEqual(r.status, "filled")
        self.assertEqual(ex.balances("alice"), bal(10, 0, 9600, 0))
        self.assertEqual(ex.balances("bob"), bal(90, 0, 400, 0))
        self.assertEqual(ex.totals(), m.Totals(100, 10_000))

    def test_partial_fills_keep_the_remainder_locked(self):
        ex = market1()
        ex.place_order("bob", "sell", 40, 4)
        r = ex.place_order("alice", "buy", 50, 10)
        self.assertEqual(r.status, "resting")
        self.assertEqual(ex.balances("alice"), bal(4, 0, 9500 + 40, 300))
        self.assertEqual(ex.balances("bob"), bal(96, 0, 160, 0))
        self.assertIs(ex.cancel_order("alice", r.id), True)
        self.assertEqual(ex.balances("alice").quote, m.Balance(9840, 0))

    def test_a_resting_maker_that_gets_filled_is_settled_with_locked_funds(self):
        ex = market1()
        ex.place_order("alice", "buy", 55, 10)
        r = ex.place_order("bob", "sell", 50, 10)
        self.assertEqual(r.status, "filled")
        self.assertEqual(ex.balances("alice"), bal(10, 0, 9450, 0))
        self.assertEqual(ex.balances("bob"), bal(90, 0, 550, 0))

    def test_ioc_and_fok_unlock_whatever_does_not_trade(self):
        ex = market1()
        ex.place_order("bob", "sell", 40, 3)
        ioc = ex.place_order("alice", "buy", 50, 10, "IOC")
        self.assertEqual(ioc.status, "cancelled")
        self.assertEqual(ex.balances("alice"), bal(3, 0, 9880, 0))
        fok = ex.place_order("alice", "buy", 50, 10, "FOK")
        self.assertEqual(fok.status, "rejected")
        self.assertEqual(ex.balances("alice").quote, m.Balance(9880, 0))

    def test_self_trade_stop_unlocks_the_cancelled_taker_remainder(self):
        ex = m.Exchange(clock)
        ex.deposit("alice", "quote", 1000)
        ex.deposit("alice", "base", 10)
        ex.place_order("alice", "sell", 10, 5)
        r = ex.place_order("alice", "buy", 10, 5)
        self.assertEqual(r.reason, "self_trade")
        self.assertEqual(ex.balances("alice"), bal(5, 5, 1000, 0))

    def test_conservation_random_trading_never_creates_or_destroys_money_or_shares(self):
        ex = m.Exchange(clock)
        owners = ["a", "b", "c", "d", "e"]
        for o in owners:
            ex.deposit(o, "quote", 5000)
            ex.deposit(o, "base", 200)
        rand = lcg(2024)
        ids = []
        for i in range(1500):
            owner = owners[int(rand() * len(owners))]
            side = "buy" if rand() < 0.5 else "sell"
            price = 8 + int(rand() * 5)
            qty = 1 + int(rand() * 20)
            tif = ["GTC", "GTC", "IOC", "FOK"][int(rand() * 4)]
            r = ex.place_order(owner, side, price, qty, tif)
            if r.status == "resting":
                ids.append((owner, r.id))
            if rand() < 0.2 and ids:
                o, id = ids[int(rand() * len(ids))]
                ex.cancel_order(o, id)
            self.assertEqual(ex.totals(), m.Totals(1000, 25_000), f"step {i}")
            for o in owners:
                b = ex.balances(o)
                for v in (b.base.available, b.base.locked, b.quote.available, b.quote.locked):
                    self.assertTrue(isinstance(v, int) and v >= 0, f"negative balance for {o} at step {i}: {b}")
        for o, id in ids:
            ex.cancel_order(o, id)
        for o in owners:
            b = ex.balances(o)
            self.assertEqual(b.base.locked + b.quote.locked, 0)


# ------------------------------------------------------------------ candles

def trade(seq, time, price, qty):
    return m.Trade(seq=seq, time=time, price=price, qty=qty)


class CandleTest(unittest.TestCase):
    def test_ohlcv_groups_trades_into_candles(self):
        trades = [trade(1, 1000, 100, 5), trade(2, 1500, 105, 2), trade(3, 1900, 98, 1),
                  trade(4, 2000, 99, 4), trade(5, 5100, 120, 3)]
        self.assertEqual(m.ohlcv(trades, 1000), [
            m.Candle(1000, 100, 105, 98, 98, 8, 3),
            m.Candle(2000, 99, 99, 99, 99, 4, 1),
            m.Candle(5000, 120, 120, 120, 120, 3, 1),
        ])

    def test_ohlcv_orders_by_time_then_seq_even_for_shuffled_input_empty_input_validation(self):
        trades = [trade(3, 10, 3, 1), trade(1, 10, 1, 1), trade(2, 10, 2, 1), trade(0, 5, 7, 1)]
        self.assertEqual(m.ohlcv(trades, 100), [m.Candle(0, 7, 7, 1, 3, 4, 4)])
        self.assertEqual(m.ohlcv([], 60_000), [])
        for bad in (0, -1, 1.5, "1000", None):
            with self.assertRaises(ValueError, msg=repr(bad)):
                m.ohlcv([], bad)

    def test_ohlcv_does_not_modify_its_input(self):
        trades = [trade(2, 10, 2, 1), trade(1, 10, 1, 1)]
        m.ohlcv(trades, 100)
        self.assertEqual([t.seq for t in trades], [2, 1])

    def test_ohlcv_of_real_book_trades(self):
        t = [0]

        def now():
            t[0] += 400
            return t[0]

        book = m.OrderBook(now)
        book.place(limit("s1", "a", "sell", 100, 10))
        trades = []
        for p in (100, 100, 100):
            trades.extend(book.place(limit(f"b{len(trades)}", "b", "buy", p, 2)).trades)
        candles = m.ohlcv(trades, 1000)
        self.assertEqual(sum(c.volume for c in candles), 6)
        self.assertEqual([c.start for c in candles], [0, 1000])


if __name__ == "__main__":
    unittest.main()
