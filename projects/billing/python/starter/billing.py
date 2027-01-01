"""Subscription billing engine: trials, renewals, proration, account credit and dunning."""

from __future__ import annotations

import time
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


class Billing:
    def __init__(
        self,
        plans: dict[str, Plan],
        gateway: Gateway,
        now: Optional[Callable[[], int]] = None,
    ):
        self.plans = plans
        self.gateway = gateway
        self.now = now or (lambda: int(time.time() * 1000))

    def subscribe(self, customer_id: str, plan_id: str, trial_days: int = 0) -> Subscription:
        raise NotImplementedError("TODO: subscribe")

    def run_billing(self) -> list[Event]:
        raise NotImplementedError("TODO: run_billing")

    def change_plan(self, customer_id: str, new_plan_id: str) -> Subscription:
        raise NotImplementedError("TODO: change_plan")

    def cancel(self, customer_id: str, at_period_end: bool = True) -> Subscription:
        raise NotImplementedError("TODO: cancel")

    def get_subscription(self, customer_id: str) -> Optional[Subscription]:
        raise NotImplementedError("TODO: get_subscription")

    def invoices(self, customer_id: str) -> list[Invoice]:
        raise NotImplementedError("TODO: invoices")
