import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)

class FakeInventory:
    def __init__(self, stock, fail_reserve=False, fail_release=False):
        self.stock = dict(stock)
        self.reservations = {}
        self.fail_reserve = fail_reserve
        self.fail_release = fail_release

    def reserve(self, order_id, items):
        if self.fail_reserve:
            raise RuntimeError("inventory down")
        for item in items:
            if self.stock.get(item["sku"], 0) < item["qty"]:
                raise ValueError("out of stock")
        for item in items:
            self.stock[item["sku"]] -= item["qty"]
        rid = f"r-{order_id}"
        self.reservations[rid] = items
        return rid

    def release(self, reservation_id):
        if self.fail_release:
            raise RuntimeError("release failed")
        for item in self.reservations.pop(reservation_id):
            self.stock[item["sku"]] += item["qty"]


class FakePayments:
    def __init__(self, fail=False):
        self.fail = fail
        self.charges = []

    def charge(self, amount_cents, token, idempotency_key):
        if self.fail:
            raise ConnectionError("card declined")
        self.charges.append({"amount_cents": amount_cents, "token": token, "idempotency_key": idempotency_key})


class FakeMailer:
    def __init__(self, fail=False):
        self.fail = fail
        self.sent = []

    def send(self, to, order_id):
        if self.fail:
            raise TimeoutError("smtp timeout")
        self.sent.append((to, order_id))


class Clock:
    def now(self):
        return "2026-01-01T00:00:00Z"


class Ids:
    def __init__(self):
        self.n = 0

    def next(self):
        self.n += 1
        return f"o{self.n}"


ORDER = {"items": [{"sku": "pen", "qty": 2}], "amount_cents": 500, "payment_token": "tok", "email": "a@x.com"}


def make(**kw):
    deps = {"payments": FakePayments(), "inventory": FakeInventory({"pen": 5}), "mailer": FakeMailer(), "clock": Clock(), "ids": Ids()}
    deps.update(kw)
    errors = []
    return lesson.Checkout(on_error=errors.append, **deps), deps, errors


class CheckoutTest(unittest.TestCase):
    def test_happy_path(self):
        c, d, errors = make()
        self.assertEqual(c.checkout(ORDER), {"order_id": "o1", "status": "paid", "paid_at": "2026-01-01T00:00:00Z"})
        self.assertEqual(d["payments"].charges, [{"amount_cents": 500, "token": "tok", "idempotency_key": "o1"}])
        self.assertEqual(d["inventory"].stock, {"pen": 3})
        self.assertEqual(d["mailer"].sent, [("a@x.com", "o1")])
        self.assertEqual(errors, [])

    def test_reservation_failure_propagates_and_charges_nothing(self):
        c, d, _ = make(inventory=FakeInventory({"pen": 1}))
        with self.assertRaises(ValueError):
            c.checkout(ORDER)
        self.assertEqual(d["payments"].charges, [])

    def test_payment_failure_releases_the_reservation(self):
        c, d, errors = make(payments=FakePayments(fail=True))
        with self.assertRaises(ConnectionError):
            c.checkout(ORDER)
        self.assertEqual(d["inventory"].stock, {"pen": 5})
        self.assertEqual(d["inventory"].reservations, {})
        self.assertEqual(d["mailer"].sent, [])
        self.assertEqual(errors, [])

    def test_release_failure_is_reported_but_the_payment_error_wins(self):
        c, d, errors = make(payments=FakePayments(fail=True), inventory=FakeInventory({"pen": 5}, fail_release=True))
        with self.assertRaises(ConnectionError):
            c.checkout(ORDER)
        self.assertEqual([str(e) for e in errors], ["release failed"])

    def test_mail_failure_does_not_undo_the_payment(self):
        c, d, errors = make(mailer=FakeMailer(fail=True))
        self.assertEqual(c.checkout(ORDER)["status"], "paid")
        self.assertEqual(len(d["payments"].charges), 1)
        self.assertEqual(d["inventory"].stock, {"pen": 3})
        self.assertEqual([type(e) for e in errors], [TimeoutError])

    def test_default_on_error_is_silent(self):
        deps = {"payments": FakePayments(), "inventory": FakeInventory({"pen": 5}), "mailer": FakeMailer(fail=True), "clock": Clock(), "ids": Ids()}
        self.assertEqual(lesson.Checkout(**deps).checkout(ORDER)["order_id"], "o1")


if __name__ == "__main__":
    unittest.main()
