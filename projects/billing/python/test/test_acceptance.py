import os
import sys
import threading
import unittest

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))

import billing as m  # noqa: E402

DAY = 24 * 60 * 60 * 1000
PERIOD = 30 * DAY
START = 1_704_067_200_000  # 2024-01-01T00:00:00Z
PLANS = {"basic": m.Plan(1000, PERIOD), "pro": m.Plan(3000, PERIOD)}


class FakeGateway:
    """script: 'ok' | 'decline' | 'throw' | callable, consumed per charge; afterwards everything succeeds."""

    def __init__(self, script):
        self.queue = list(script)
        self.calls = []
        self.lock = threading.Lock()

    def charge(self, request):
        with self.lock:
            self.calls.append(request)
            step = self.queue.pop(0) if self.queue else "ok"
            n = len(self.calls)
        if callable(step):
            return step(request)
        if step == "throw":
            raise RuntimeError("gateway timeout")
        if step == "decline":
            return m.ChargeResult(ok=False, reason="card_declined")
        return m.ChargeResult(ok=True, charge_id=f"ch_{n}")


class Setup:
    def __init__(self, script=(), plans=None):
        self.t = START
        self.gateway = FakeGateway(script)
        self.calls = self.gateway.calls
        self.billing = m.Billing(plans or PLANS, self.gateway, now=lambda: self.t)

    def at(self, ms):
        self.t = START + ms

    def advance(self, ms):
        self.t += ms


def types(events):
    return [e.type for e in events]


class BillingTest(unittest.TestCase):
    def assertCode(self, code, fn, *args, **kwargs):
        with self.assertRaises(m.BillingError) as ctx:
            fn(*args, **kwargs)
        self.assertEqual(ctx.exception.code, code)

    # ------------------------------------------------------------ subscribing

    def test_subscribe_without_a_trial_charges_the_first_period_immediately(self):
        s = Setup()
        sub = s.billing.subscribe("c1", "basic")
        self.assertEqual(
            sub,
            m.Subscription(
                customer_id="c1", plan_id="basic", status="active", period_start=START, period_end=START + PERIOD,
                trial_end=None, cancel_at_period_end=False, credit_cents=0, failed_attempts=0,
                next_retry_at=None, canceled_at=None, cancel_reason=None,
            ),
        )
        self.assertEqual(len(s.calls), 1)
        call = s.calls[0]
        self.assertEqual((call.customer_id, call.amount_cents, call.idempotency_key), ("c1", 1000, "inv_1:1"))
        self.assertIsInstance(call.description, str)
        invoices = s.billing.invoices("c1")
        self.assertEqual(len(invoices), 1)
        self.assertEqual(
            invoices[0],
            m.Invoice(
                id="inv_1", customer_id="c1", status="paid", lines=[m.Line("basic subscription", 1000)],
                total_cents=1000, attempts=1, period_start=START, period_end=START + PERIOD,
                created_at=START, paid_at=START,
            ),
        )
        self.assertEqual(s.billing.get_subscription("c1"), sub)

    def test_subscribe_validation(self):
        s = Setup()
        self.assertCode("unknown_plan", s.billing.subscribe, "c1", "platinum")
        s.billing.subscribe("c1", "basic")
        self.assertCode("already_subscribed", s.billing.subscribe, "c1", "pro")
        self.assertIsNone(s.billing.get_subscription("nobody"))
        self.assertEqual(s.billing.invoices("nobody"), [])

    def test_a_declined_first_payment_throws_creates_no_subscription_and_keeps_a_void_invoice(self):
        s = Setup(["decline"])
        self.assertCode("payment_failed", s.billing.subscribe, "c1", "basic")
        self.assertIsNone(s.billing.get_subscription("c1"))
        self.assertEqual([(i.status, i.attempts) for i in s.billing.invoices("c1")], [("void", 1)])
        s.billing.subscribe("c1", "basic")
        self.assertEqual(s.billing.get_subscription("c1").status, "active")

    def test_a_free_trial_does_not_charge_until_it_ends(self):
        s = Setup()
        sub = s.billing.subscribe("c1", "basic", trial_days=14)
        self.assertEqual((sub.status, sub.trial_end, sub.period_end), ("trialing", START + 14 * DAY, START + 14 * DAY))
        self.assertEqual(len(s.calls), 0)
        self.assertEqual(s.billing.invoices("c1"), [])
        s.at(14 * DAY - 1)
        self.assertEqual(s.billing.run_billing(), [])
        self.assertEqual(len(s.calls), 0)

        s.at(14 * DAY)
        events = s.billing.run_billing()
        self.assertEqual(events, [m.Event("trial_converted", "c1", "inv_1", START + 14 * DAY)])
        converted = s.billing.get_subscription("c1")
        self.assertEqual(
            (converted.status, converted.period_start, converted.period_end, converted.trial_end),
            ("active", START + 14 * DAY, START + 44 * DAY, START + 14 * DAY),
        )
        self.assertEqual(len(s.calls), 1)

    def test_a_failed_charge_when_the_trial_ends_starts_dunning(self):
        s = Setup(["decline"])
        s.billing.subscribe("c1", "basic", trial_days=7)
        s.at(7 * DAY)
        events = s.billing.run_billing()
        self.assertEqual(
            events,
            [m.Event("payment_failed", "c1", "inv_1", START + 7 * DAY, attempt=1, next_retry_at=START + 8 * DAY)],
        )
        self.assertEqual(s.billing.get_subscription("c1").status, "past_due")

    # ------------------------------------------------------------ renewals

    def test_renewals_are_anchored_to_the_period_end_and_are_charged_once(self):
        s = Setup()
        s.billing.subscribe("c1", "basic")
        s.at(PERIOD - 1)
        self.assertEqual(s.billing.run_billing(), [])
        s.at(PERIOD + 5 * 60 * 1000)
        events = s.billing.run_billing()
        self.assertEqual(events, [m.Event("renewed", "c1", "inv_2", START + PERIOD)])
        sub = s.billing.get_subscription("c1")
        self.assertEqual((sub.period_start, sub.period_end), (START + PERIOD, START + 2 * PERIOD))
        self.assertEqual(len(s.calls), 2)
        self.assertEqual(s.billing.run_billing(), [], "a second run for the same moment does nothing")
        self.assertEqual(len(s.calls), 2)
        self.assertEqual(s.calls[1].idempotency_key, "inv_2:1")

    def test_concurrent_run_billing_calls_cannot_double_charge(self):
        s = Setup()
        s.billing.subscribe("c1", "basic")
        s.at(PERIOD)
        results = [None] * 3
        start = threading.Barrier(3)

        def worker(i):
            start.wait(timeout=5)
            results[i] = s.billing.run_billing()

        threads = [threading.Thread(target=worker, args=(i,), daemon=True) for i in range(3)]
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=10)
        self.assertFalse(any(t.is_alive() for t in threads))
        self.assertEqual(len(s.calls), 2)
        self.assertEqual(sorted(len(r) for r in results), [0, 0, 1])

    def test_after_a_long_outage_every_missed_period_is_invoiced_in_order(self):
        s = Setup()
        s.billing.subscribe("c1", "basic")
        s.at(3 * PERIOD + DAY)
        events = s.billing.run_billing()
        self.assertEqual(
            [(e.type, e.at - START) for e in events],
            [("renewed", PERIOD), ("renewed", 2 * PERIOD), ("renewed", 3 * PERIOD)],
        )
        self.assertEqual(len(s.calls), 4)
        self.assertEqual(s.billing.get_subscription("c1").period_end, START + 4 * PERIOD)
        self.assertEqual([i.id for i in s.billing.invoices("c1")], ["inv_1", "inv_2", "inv_3", "inv_4"])

    def test_events_from_several_customers_come_out_in_time_order(self):
        s = Setup(plans={"fast": m.Plan(100, 10 * DAY), "slow": m.Plan(200, 25 * DAY)})
        s.billing.subscribe("slow-customer", "slow")
        s.billing.subscribe("fast-customer", "fast")
        s.at(30 * DAY)
        events = s.billing.run_billing()
        self.assertEqual(
            [(e.customer_id, e.at - START) for e in events],
            [("fast-customer", 10 * DAY), ("fast-customer", 20 * DAY), ("slow-customer", 25 * DAY), ("fast-customer", 30 * DAY)],
        )

    # ------------------------------------------------------------ dunning

    def test_dunning_retries_1_3_and_5_days_after_the_due_time_then_cancels(self):
        s = Setup(["ok", "decline", "decline", "decline", "decline"])
        s.billing.subscribe("c1", "basic")

        s.at(PERIOD + 4 * 3600 * 1000)
        events = s.billing.run_billing()
        self.assertEqual(
            events,
            [m.Event("payment_failed", "c1", "inv_2", START + PERIOD, attempt=1, next_retry_at=START + PERIOD + DAY)],
        )
        sub = s.billing.get_subscription("c1")
        self.assertEqual(
            (sub.status, sub.failed_attempts, sub.next_retry_at, sub.period_end),
            ("past_due", 1, START + PERIOD + DAY, START + PERIOD),
        )
        self.assertEqual(s.billing.invoices("c1")[1].status, "open")

        s.at(PERIOD + DAY - 1)
        self.assertEqual(s.billing.run_billing(), [])
        s.at(PERIOD + DAY)
        events = s.billing.run_billing()
        self.assertEqual(
            events,
            [m.Event("payment_failed", "c1", "inv_2", START + PERIOD + DAY, attempt=2, next_retry_at=START + PERIOD + 3 * DAY)],
        )

        s.at(PERIOD + 3 * DAY)
        events = s.billing.run_billing()
        self.assertEqual(
            [(e.type, e.attempt, e.next_retry_at) for e in events],
            [("payment_failed", 3, START + PERIOD + 5 * DAY)],
        )

        s.at(PERIOD + 5 * DAY)
        events = s.billing.run_billing()
        self.assertEqual(types(events), ["payment_failed", "canceled"])
        self.assertEqual((events[0].attempt, events[0].next_retry_at, events[1].reason), (4, None, "dunning_exhausted"))
        sub = s.billing.get_subscription("c1")
        self.assertEqual(
            (sub.status, sub.cancel_reason, sub.canceled_at, sub.next_retry_at),
            ("canceled", "dunning_exhausted", START + PERIOD + 5 * DAY, None),
        )
        invoice = s.billing.invoices("c1")[1]
        self.assertEqual((invoice.status, invoice.attempts), ("uncollectible", 4))
        self.assertEqual([c.idempotency_key for c in s.calls[1:]], ["inv_2:1", "inv_2:2", "inv_2:3", "inv_2:4"])

        s.at(10 * PERIOD)
        self.assertEqual(s.billing.run_billing(), [], "canceled subscriptions are never billed")
        self.assertEqual(len(s.calls), 5)

    def test_dunning_a_retry_that_succeeds_recovers_without_moving_the_billing_anchor(self):
        s = Setup(["ok", "decline", "decline", "ok"])
        s.billing.subscribe("c1", "basic")
        s.at(PERIOD)
        s.billing.run_billing()
        s.at(PERIOD + 3 * DAY)
        events = s.billing.run_billing()
        self.assertEqual(types(events), ["payment_failed", "payment_recovered"])
        self.assertEqual(events[-1].at, START + PERIOD + 3 * DAY)
        sub = s.billing.get_subscription("c1")
        self.assertEqual(
            (sub.status, sub.failed_attempts, sub.next_retry_at, sub.period_start, sub.period_end),
            ("active", 0, None, START + PERIOD, START + 2 * PERIOD),
        )
        invoice = s.billing.invoices("c1")[1]
        self.assertEqual((invoice.status, invoice.attempts, invoice.paid_at), ("paid", 3, START + PERIOD + 3 * DAY))

        s.at(2 * PERIOD)
        self.assertEqual(types(s.billing.run_billing()), ["renewed"])

    def test_a_raised_gateway_error_counts_as_a_failed_attempt(self):
        s = Setup(["ok", "throw"])
        s.billing.subscribe("c1", "basic")
        s.at(PERIOD)
        events = s.billing.run_billing()
        self.assertEqual(types(events), ["payment_failed"])
        self.assertEqual(s.billing.get_subscription("c1").status, "past_due")

    def test_every_charge_uses_a_distinct_idempotency_key_and_a_positive_integer_amount(self):
        s = Setup(["ok", "decline", "decline", "ok", "ok", "decline"])
        s.billing.subscribe("a", "basic")
        s.billing.subscribe("b", "pro", trial_days=3)
        for day in range(1, 121):
            s.at(day * DAY)
            s.billing.run_billing()
        try:
            s.billing.change_plan("a", "pro")
        except m.BillingError:
            pass
        keys = [c.idempotency_key for c in s.calls]
        self.assertEqual(len(set(keys)), len(keys), f"duplicate keys: {keys}")
        for c in s.calls:
            self.assertIsInstance(c.amount_cents, int)
            self.assertGreater(c.amount_cents, 0, f"bad amount {c.amount_cents}")

    # ------------------------------------------------------------ cancellation

    def test_cancel_at_period_end_access_continues_then_ends_without_a_charge(self):
        s = Setup()
        s.billing.subscribe("c1", "basic")
        s.at(10 * DAY)
        sub = s.billing.cancel("c1")
        self.assertEqual((sub.status, sub.cancel_at_period_end), ("active", True))
        s.at(PERIOD - 1)
        self.assertEqual(s.billing.run_billing(), [])
        s.at(PERIOD)
        events = s.billing.run_billing()
        self.assertEqual(events, [m.Event("canceled", "c1", None, START + PERIOD, reason="requested")])
        self.assertEqual(len(s.calls), 1, "no renewal charge")
        done = s.billing.get_subscription("c1")
        self.assertEqual((done.status, done.canceled_at, done.cancel_reason), ("canceled", START + PERIOD, "requested"))
        self.assertCode("already_canceled", s.billing.cancel, "c1")

    def test_cancel_immediately_ends_the_subscription_now(self):
        s = Setup()
        s.billing.subscribe("c1", "basic")
        s.at(5 * DAY)
        sub = s.billing.cancel("c1", at_period_end=False)
        self.assertEqual((sub.status, sub.canceled_at, sub.cancel_reason), ("canceled", START + 5 * DAY, "requested"))
        s.at(5 * PERIOD)
        self.assertEqual(s.billing.run_billing(), [])
        self.assertEqual(len(s.calls), 1)
        self.assertCode("no_subscription", s.billing.cancel, "nobody")

    def test_cancelling_during_a_trial_at_the_end_of_the_trial_charges_nothing(self):
        s = Setup()
        s.billing.subscribe("c1", "basic", trial_days=7)
        s.billing.cancel("c1")
        s.at(7 * DAY)
        self.assertEqual(types(s.billing.run_billing()), ["canceled"])
        self.assertEqual(len(s.calls), 0)
        self.assertEqual(s.billing.invoices("c1"), [])

    def test_cancelling_a_past_due_subscription_ends_it_now_and_voids_the_open_invoice(self):
        s = Setup(["ok", "decline"])
        s.billing.subscribe("c1", "basic")
        s.at(PERIOD)
        s.billing.run_billing()
        sub = s.billing.cancel("c1")
        self.assertEqual((sub.status, sub.cancel_reason), ("canceled", "requested"))
        self.assertEqual(s.billing.invoices("c1")[1].status, "void")
        s.at(PERIOD + 10 * DAY)
        self.assertEqual(s.billing.run_billing(), [])

    def test_a_canceled_customer_can_subscribe_again(self):
        s = Setup()
        s.billing.subscribe("c1", "basic")
        s.billing.cancel("c1", at_period_end=False)
        s.at(2 * DAY)
        sub = s.billing.subscribe("c1", "pro")
        self.assertEqual((sub.status, sub.plan_id, sub.period_start), ("active", "pro", START + 2 * DAY))
        self.assertFalse(sub.cancel_at_period_end)

    # ------------------------------------------------------------ plan changes

    def test_upgrade_mid_period_prorated_credit_and_charge_charged_immediately_new_price_at_renewal(self):
        s = Setup()
        s.billing.subscribe("c1", "basic")
        s.at(15 * DAY)
        sub = s.billing.change_plan("c1", "pro")
        self.assertEqual(sub.plan_id, "pro")
        self.assertEqual(len(s.calls), 2)
        self.assertEqual(s.calls[1].amount_cents, 1000)
        inv = s.billing.invoices("c1")[1]
        self.assertEqual(inv.lines, [m.Line("Unused time on basic", -500), m.Line("Remaining time on pro", 1500)])
        self.assertEqual((inv.total_cents, inv.status, inv.period_start, inv.period_end), (1000, "paid", START, START + PERIOD))
        self.assertEqual((sub.period_start, sub.period_end), (START, START + PERIOD), "the period does not change")
        s.at(PERIOD)
        s.billing.run_billing()
        self.assertEqual(s.calls[2].amount_cents, 3000)

    def test_proration_rounds_each_line_once_to_the_nearest_cent(self):
        s = Setup()
        s.billing.subscribe("c1", "basic")
        s.at(20 * DAY)  # one third of the period remains
        s.billing.change_plan("c1", "pro")
        inv = s.billing.invoices("c1")[1]
        self.assertEqual([line.amount_cents for line in inv.lines], [-333, 1000])
        self.assertEqual(inv.total_cents, 667)
        self.assertEqual(s.calls[1].amount_cents, 667)

    def test_upgrade_at_the_very_start_and_very_end_of_a_period(self):
        start = Setup()
        start.billing.subscribe("c1", "basic")
        start.billing.change_plan("c1", "pro")
        self.assertEqual([line.amount_cents for line in start.billing.invoices("c1")[1].lines], [-1000, 3000])
        end = Setup()
        end.billing.subscribe("c1", "basic")
        end.at(PERIOD)
        end.billing.change_plan("c1", "pro")
        self.assertEqual([line.amount_cents for line in end.billing.invoices("c1")[1].lines], [0, 0])
        self.assertEqual(len(end.calls), 1, "a zero total never reaches the gateway")

    def test_downgrade_no_charge_the_difference_becomes_account_credit_that_pays_the_next_invoice(self):
        s = Setup()
        s.billing.subscribe("c1", "pro")
        s.at(15 * DAY)
        sub = s.billing.change_plan("c1", "basic")
        self.assertEqual(len(s.calls), 1, "no refund and no charge")
        self.assertEqual(sub.credit_cents, 1000)
        inv = s.billing.invoices("c1")[1]
        self.assertEqual(
            ([line.amount_cents for line in inv.lines], inv.total_cents, inv.status, inv.attempts),
            ([-1500, 500], -1000, "paid", 0),
        )

        s.at(PERIOD)
        events = s.billing.run_billing()
        self.assertEqual(types(events), ["renewed"])
        self.assertEqual(len(s.calls), 1, "the renewal is fully covered by credit: basic costs 1000")
        renewal = s.billing.invoices("c1")[2]
        self.assertEqual(
            (renewal.lines, renewal.total_cents, renewal.status),
            ([m.Line("basic subscription", 1000), m.Line("Account credit", -1000)], 0, "paid"),
        )
        self.assertEqual(s.billing.get_subscription("c1").credit_cents, 0)

    def test_partial_account_credit_reduces_the_next_charge(self):
        s = Setup()
        s.billing.subscribe("c1", "pro")
        s.at(10 * DAY)  # two thirds remain
        s.billing.change_plan("c1", "basic")  # credit 2000, charge 667 -> -1333
        self.assertEqual(s.billing.get_subscription("c1").credit_cents, 1333)
        s.at(PERIOD)
        s.billing.run_billing()
        self.assertEqual(len(s.calls), 1, "credit of 1333 covers the 1000 renewal entirely")
        self.assertEqual(s.billing.get_subscription("c1").credit_cents, 333)
        s.at(2 * PERIOD)
        s.billing.run_billing()
        self.assertEqual(s.calls[-1].amount_cents, 667)
        self.assertEqual(s.billing.get_subscription("c1").credit_cents, 0)

    def test_a_declined_upgrade_changes_nothing(self):
        s = Setup(["ok", "decline"])
        s.billing.subscribe("c1", "basic")
        s.at(15 * DAY)
        self.assertCode("payment_failed", s.billing.change_plan, "c1", "pro")
        self.assertEqual(s.billing.get_subscription("c1").plan_id, "basic")
        self.assertEqual(s.billing.invoices("c1")[1].status, "void")

    def test_changing_plans_during_a_trial_is_free_and_immediate(self):
        s = Setup()
        s.billing.subscribe("c1", "basic", trial_days=14)
        sub = s.billing.change_plan("c1", "pro")
        self.assertEqual((sub.plan_id, sub.status), ("pro", "trialing"))
        self.assertEqual(len(s.calls), 0)
        self.assertEqual(s.billing.invoices("c1"), [])

    def test_plan_change_validation(self):
        s = Setup(["ok", "decline"])
        self.assertCode("no_subscription", s.billing.change_plan, "ghost", "pro")
        s.billing.subscribe("c1", "basic")
        self.assertCode("same_plan", s.billing.change_plan, "c1", "basic")
        self.assertCode("unknown_plan", s.billing.change_plan, "c1", "gold")
        s.at(PERIOD)
        s.billing.run_billing()
        self.assertEqual(s.billing.get_subscription("c1").status, "past_due")
        self.assertCode("invalid_state", s.billing.change_plan, "c1", "pro")
        s.billing.cancel("c1", at_period_end=False)
        self.assertCode("no_subscription", s.billing.change_plan, "c1", "pro")

    # ------------------------------------------------------------ reads

    def test_reads_return_copies_not_live_objects(self):
        s = Setup()
        s.billing.subscribe("c1", "basic")
        s.billing.get_subscription("c1").status = "hacked"
        s.billing.invoices("c1")[0].total_cents = 0
        s.billing.invoices("c1")[0].lines.append(m.Line("free money", -1000))
        self.assertEqual(s.billing.get_subscription("c1").status, "active")
        self.assertEqual(s.billing.invoices("c1")[0].total_cents, 1000)
        self.assertEqual(len(s.billing.invoices("c1")[0].lines), 1)

    def test_customers_are_independent(self):
        s = Setup(["ok", "ok", "ok", "decline"])
        s.billing.subscribe("good", "basic")
        s.billing.subscribe("bad", "basic")
        s.at(PERIOD)
        events = s.billing.run_billing()
        self.assertEqual([(e.customer_id, e.type) for e in events], [("good", "renewed"), ("bad", "payment_failed")])
        self.assertEqual(
            [s.billing.get_subscription("good").status, s.billing.get_subscription("bad").status],
            ["active", "past_due"],
        )
        self.assertEqual(len(s.calls), 4)


if __name__ == "__main__":
    unittest.main()
