"""Subscription billing engine: trials, renewals, proration, account credit and dunning."""

from __future__ import annotations

import threading
import time
import copy
from dataclasses import dataclass
from typing import Callable, Optional, Protocol

DAY = 24 * 60 * 60 * 1000  # milliseconds

# Error codes carried by BillingError.code.
UNKNOWN_PLAN = "unknown_plan"
ALREADY_SUBSCRIBED = "already_subscribed"
PAYMENT_FAILED = "payment_failed"
NO_SUBSCRIPTION = "no_subscription"
INVALID_STATE = "invalid_state"
SAME_PLAN = "same_plan"
ALREADY_CANCELED = "already_canceled"


class BillingError(Exception):
    def __init__(self, code: str, message: Optional[str] = None):
        super().__init__(message or code)
        self.code = code


@dataclass(frozen=True)
class Plan:
    price_cents: int
    period_ms: int


@dataclass
class ChargeRequest:
    customer_id: str
    amount_cents: int
    idempotency_key: str
    description: str


@dataclass
class ChargeResult:
    ok: bool
    charge_id: str = ""
    reason: str = ""


class Gateway(Protocol):
    def charge(self, request: ChargeRequest) -> ChargeResult:
        """Return a ChargeResult, or raise any exception for a network error."""


@dataclass
class Line:
    description: str
    amount_cents: int


@dataclass
class Invoice:
    id: str
    customer_id: str
    status: str  # "paid", "open", "void" or "uncollectible"
    lines: list[Line]
    total_cents: int
    attempts: int
    period_start: int
    period_end: int
    created_at: int
    paid_at: Optional[int] = None


@dataclass
class Subscription:
    customer_id: str
    plan_id: str
    status: str  # "trialing", "active", "past_due" or "canceled"
    period_start: int
    period_end: int
    trial_end: Optional[int] = None
    cancel_at_period_end: bool = False
    credit_cents: int = 0
    failed_attempts: int = 0
    next_retry_at: Optional[int] = None
    canceled_at: Optional[int] = None
    cancel_reason: Optional[str] = None


@dataclass
class Event:
    type: str  # trial_converted, renewed, payment_failed, payment_recovered, canceled
    customer_id: str
    invoice_id: Optional[str]
    at: int
    attempt: Optional[int] = None  # payment_failed only
    next_retry_at: Optional[int] = None  # payment_failed only
    reason: Optional[str] = None  # canceled only


RETRY_OFFSETS = [1 * DAY, 3 * DAY, 5 * DAY]
MAX_ATTEMPTS = len(RETRY_OFFSETS) + 1


class _State:
    """Internal subscription record; Subscription is the public copy."""

    def __init__(self, customer_id: str, plan_id: str, period_start: int, period_end: int):
        self.customer_id = customer_id
        self.plan_id = plan_id
        self.status = "active"
        self.period_start = period_start
        self.period_end = period_end
        self.trial_end: Optional[int] = None
        self.cancel_at_period_end = False
        self.failed_attempts = 0
        self.next_retry_at: Optional[int] = None
        self.canceled_at: Optional[int] = None
        self.cancel_reason: Optional[str] = None
        self.due_at = 0
        self.open_invoice: Optional[Invoice] = None


class Billing:
    """All methods run one at a time, in the order they acquire the lock."""

    def __init__(
        self,
        plans: dict[str, Plan],
        gateway: Gateway,
        now: Optional[Callable[[], int]] = None,
    ):
        self.plans = plans
        self.gateway = gateway
        self.now = now or (lambda: int(time.time() * 1000))
        self._lock = threading.RLock()
        self._subs: dict[str, _State] = {}  # insertion order breaks ties between customers
        self._credit: dict[str, int] = {}
        self._invoices: dict[str, list[Invoice]] = {}
        self._invoice_seq = 0

    # ------------------------------------------------------------ helpers

    def _plan(self, plan_id: str) -> Plan:
        if plan_id not in self.plans:
            raise BillingError(UNKNOWN_PLAN, f"unknown plan {plan_id}")
        return self.plans[plan_id]

    def _new_invoice(self, customer_id, lines, period_start, period_end, created_at) -> Invoice:
        self._invoice_seq += 1
        invoice = Invoice(
            id=f"inv_{self._invoice_seq}",
            customer_id=customer_id,
            status="open",
            lines=lines,
            total_cents=sum(line.amount_cents for line in lines),
            attempts=0,
            period_start=period_start,
            period_end=period_end,
            created_at=created_at,
        )
        self._invoices.setdefault(customer_id, []).append(invoice)
        return invoice

    def _period_invoice(self, customer_id: str, plan_id: str, period_start: int, at: int) -> Invoice:
        plan = self._plan(plan_id)
        lines = [Line(f"{plan_id} subscription", plan.price_cents)]
        available = self._credit.get(customer_id, 0)
        applied = min(available, plan.price_cents)
        if applied > 0:
            lines.append(Line("Account credit", 0 - applied))
            self._credit[customer_id] = available - applied
        return self._new_invoice(customer_id, lines, period_start, period_start + plan.period_ms, at)

    def _charge(self, invoice: Invoice, at: int) -> tuple[bool, str]:
        """Charge the invoice. A zero total is paid without calling the gateway."""
        if invoice.total_cents <= 0:
            invoice.status = "paid"
            invoice.paid_at = at
            return True, ""
        invoice.attempts += 1
        request = ChargeRequest(
            customer_id=invoice.customer_id,
            amount_cents=invoice.total_cents,
            idempotency_key=f"{invoice.id}:{invoice.attempts}",
            description=f"Invoice {invoice.id}",
        )
        try:
            result = self.gateway.charge(request)
        except Exception:
            result = ChargeResult(ok=False, reason="gateway_error")
        if result is not None and result.ok:
            invoice.status = "paid"
            invoice.paid_at = at
            return True, ""
        return False, (result.reason if result is not None and result.reason else "declined")

    @staticmethod
    def _cancel_now(sub: _State, at: int, reason: str) -> None:
        sub.status = "canceled"
        sub.canceled_at = at
        sub.cancel_reason = reason
        sub.next_retry_at = None

    @staticmethod
    def _due_time(sub: _State) -> Optional[int]:
        if sub.status == "trialing":
            return sub.trial_end
        if sub.status == "active":
            return sub.period_end
        if sub.status == "past_due":
            return sub.next_retry_at
        return None

    def _start_period(self, sub: _State, at: int, events: list[Event]) -> None:
        """Trial end or period end: invoice the next period and charge it."""
        if sub.cancel_at_period_end:
            self._cancel_now(sub, at, "requested")
            events.append(Event("canceled", sub.customer_id, None, at, reason="requested"))
            return
        was_trial = sub.status == "trialing"
        invoice = self._period_invoice(sub.customer_id, sub.plan_id, at, at)
        ok, _ = self._charge(invoice, at)
        if ok:
            sub.status = "active"
            sub.period_start = invoice.period_start
            sub.period_end = invoice.period_end
            sub.failed_attempts = 0
            kind = "trial_converted" if was_trial else "renewed"
            events.append(Event(kind, sub.customer_id, invoice.id, at))
            return
        sub.status = "past_due"
        sub.failed_attempts = 1
        sub.due_at = at
        sub.open_invoice = invoice
        sub.next_retry_at = at + RETRY_OFFSETS[0]
        events.append(
            Event("payment_failed", sub.customer_id, invoice.id, at, attempt=1, next_retry_at=sub.next_retry_at)
        )

    def _retry(self, sub: _State, at: int, events: list[Event]) -> None:
        invoice = sub.open_invoice
        ok, _ = self._charge(invoice, at)
        if ok:
            sub.status = "active"
            sub.period_start = invoice.period_start
            sub.period_end = invoice.period_end
            sub.failed_attempts = 0
            sub.next_retry_at = None
            sub.open_invoice = None
            events.append(Event("payment_recovered", sub.customer_id, invoice.id, at))
            return
        sub.failed_attempts += 1
        if sub.failed_attempts >= MAX_ATTEMPTS:
            events.append(
                Event("payment_failed", sub.customer_id, invoice.id, at, attempt=sub.failed_attempts, next_retry_at=None)
            )
            invoice.status = "uncollectible"
            self._cancel_now(sub, at, "dunning_exhausted")
            events.append(Event("canceled", sub.customer_id, invoice.id, at, reason="dunning_exhausted"))
            return
        sub.next_retry_at = sub.due_at + RETRY_OFFSETS[sub.failed_attempts - 1]
        events.append(
            Event(
                "payment_failed", sub.customer_id, invoice.id, at,
                attempt=sub.failed_attempts, next_retry_at=sub.next_retry_at,
            )
        )

    def _public(self, sub: _State) -> Subscription:
        return Subscription(
            customer_id=sub.customer_id,
            plan_id=sub.plan_id,
            status=sub.status,
            period_start=sub.period_start,
            period_end=sub.period_end,
            trial_end=sub.trial_end,
            cancel_at_period_end=sub.cancel_at_period_end,
            credit_cents=self._credit.get(sub.customer_id, 0),
            failed_attempts=sub.failed_attempts,
            next_retry_at=sub.next_retry_at,
            canceled_at=sub.canceled_at,
            cancel_reason=sub.cancel_reason,
        )

    # ------------------------------------------------------------ API

    def subscribe(self, customer_id: str, plan_id: str, trial_days: int = 0) -> Subscription:
        with self._lock:
            plan = self._plan(plan_id)
            existing = self._subs.get(customer_id)
            if existing is not None and existing.status != "canceled":
                raise BillingError(ALREADY_SUBSCRIBED)
            at = self.now()
            sub = _State(customer_id, plan_id, at, at + plan.period_ms)
            if trial_days > 0:
                sub.status = "trialing"
                sub.trial_end = at + trial_days * DAY
                sub.period_end = sub.trial_end
            else:
                invoice = self._period_invoice(customer_id, plan_id, at, at)
                ok, reason = self._charge(invoice, at)
                if not ok:
                    invoice.status = "void"
                    raise BillingError(PAYMENT_FAILED, f"payment failed: {reason}")
            self._subs[customer_id] = sub
            return self._public(sub)

    def run_billing(self) -> list[Event]:
        with self._lock:
            events: list[Event] = []
            for _ in range(10_000):
                current = self.now()
                nxt: Optional[_State] = None
                for sub in self._subs.values():
                    due = self._due_time(sub)
                    if due is not None and due <= current and (nxt is None or due < self._due_time(nxt)):
                        nxt = sub
                if nxt is None:
                    break
                at = self._due_time(nxt)
                if nxt.status == "past_due":
                    self._retry(nxt, at, events)
                else:
                    self._start_period(nxt, at, events)
            return events

    def change_plan(self, customer_id: str, new_plan_id: str) -> Subscription:
        with self._lock:
            sub = self._subs.get(customer_id)
            if sub is None or sub.status == "canceled":
                raise BillingError(NO_SUBSCRIPTION)
            if sub.status not in ("active", "trialing"):
                raise BillingError(INVALID_STATE, f"cannot change plan while {sub.status}")
            new = self._plan(new_plan_id)
            if new_plan_id == sub.plan_id:
                raise BillingError(SAME_PLAN)
            if sub.status == "trialing":
                sub.plan_id = new_plan_id
                return self._public(sub)
            at = self.now()
            old = self._plan(sub.plan_id)
            length = sub.period_end - sub.period_start
            remaining = min(length, max(0, sub.period_end - at)) if length > 0 else 0
            credit_cents = _round_fraction(old.price_cents, remaining, length)
            charge_cents = _round_fraction(new.price_cents, remaining, length)
            invoice = self._new_invoice(
                customer_id,
                [
                    Line(f"Unused time on {sub.plan_id}", 0 - credit_cents),
                    Line(f"Remaining time on {new_plan_id}", charge_cents),
                ],
                sub.period_start, sub.period_end, at,
            )
            ok, reason = self._charge(invoice, at)
            if not ok:
                invoice.status = "void"
                raise BillingError(PAYMENT_FAILED, f"payment failed: {reason}")
            if invoice.total_cents < 0:
                self._credit[customer_id] = self._credit.get(customer_id, 0) - invoice.total_cents
            sub.plan_id = new_plan_id
            return self._public(sub)

    def cancel(self, customer_id: str, at_period_end: bool = True) -> Subscription:
        with self._lock:
            sub = self._subs.get(customer_id)
            if sub is None:
                raise BillingError(NO_SUBSCRIPTION)
            if sub.status == "canceled":
                raise BillingError(ALREADY_CANCELED)
            if at_period_end and sub.status != "past_due":
                sub.cancel_at_period_end = True
            else:
                if sub.open_invoice is not None:
                    sub.open_invoice.status = "void"
                    sub.open_invoice = None
                self._cancel_now(sub, self.now(), "requested")
            return self._public(sub)

    def get_subscription(self, customer_id: str) -> Optional[Subscription]:
        with self._lock:
            sub = self._subs.get(customer_id)
            return self._public(sub) if sub is not None else None

    def invoices(self, customer_id: str) -> list[Invoice]:
        with self._lock:
            return copy.deepcopy(self._invoices.get(customer_id, []))


def _round_fraction(price: int, remaining: int, length: int) -> int:
    """round(price * remaining / length) with halves rounded up, in integer arithmetic."""
    if length <= 0:
        return 0
    return (2 * price * remaining + length) // (2 * length)
