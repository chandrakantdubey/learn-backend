"""Cron expression parser and job scheduler. All times are UTC. See ../README.md."""

import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Callable, Optional, Union

UTC = timezone.utc


class CronError(ValueError):
    """Raised for every invalid cron expression."""


class DuplicateJobError(Exception):
    """Raised by Scheduler.schedule when the job name is already taken."""


@dataclass(frozen=True)
class ParsedCron:
    minutes: tuple
    hours: tuple
    days_of_month: tuple
    months: tuple
    days_of_week: tuple
    dom_star: bool
    dow_star: bool


@dataclass(frozen=True)
class JobInfo:
    scheduled_for: datetime
    now: datetime


@dataclass(frozen=True)
class JobStatus:
    name: str
    expression: str
    next_run: Optional[datetime]
    running: bool
    last_run: Optional[datetime]
    last_error: Optional[str]
    runs: int
    failures: int
    skipped: int


TimeLike = Union[datetime, int, float]


def parse_cron(expression: str) -> ParsedCron:
    raise NotImplementedError("TODO: parse_cron")


def matches(expression, when: TimeLike) -> bool:
    raise NotImplementedError("TODO: matches")


def next_run(expression, after: TimeLike) -> Optional[datetime]:
    raise NotImplementedError("TODO: next_run")


def next_runs(expression, after: TimeLike, count: int) -> list:
    raise NotImplementedError("TODO: next_runs")


class Scheduler:
    """Runs jobs on time. Each started job runs in its own thread."""

    def __init__(self, now: Optional[Callable[[], datetime]] = None):
        self._now = now or (lambda: datetime.now(UTC))
        self._lock = threading.Lock()

    def schedule(self, name, expression, fn, *, overlap=False):
        raise NotImplementedError("TODO: Scheduler.schedule")

    def unschedule(self, name) -> bool:
        raise NotImplementedError("TODO: Scheduler.unschedule")

    def tick(self):
        raise NotImplementedError("TODO: Scheduler.tick")

    def list_jobs(self) -> list:
        raise NotImplementedError("TODO: Scheduler.list_jobs")

    def start(self, interval: float = 1.0):
        raise NotImplementedError("TODO: Scheduler.start")

    def stop(self):
        raise NotImplementedError("TODO: Scheduler.stop")
