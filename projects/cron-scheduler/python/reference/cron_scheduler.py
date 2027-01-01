"""Cron expression parser and job scheduler (reference solution). All times are UTC."""

import math
import re
import threading
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Callable, Optional, Union

UTC = timezone.utc
EPOCH = datetime(1970, 1, 1, tzinfo=UTC)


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


ALIASES = {
    "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0",
    "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *",
}
MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"]

# (name, min, max, names, name_base)
FIELDS = [
    ("minute", 0, 59, None, 0),
    ("hour", 0, 23, None, 0),
    ("day of month", 1, 31, None, 0),
    ("month", 1, 12, MONTHS, 1),
    ("day of week", 0, 7, DAYS, 0),
]

_DIGITS = re.compile(r"[0-9]+")


def _value(text, field):
    name, lo, hi, names, base = field
    if _DIGITS.fullmatch(text):
        n = int(text)
        if n < lo or n > hi:
            raise CronError(f"{name}: {n} is outside {lo}-{hi}")
        return n
    if names is None or text.upper() not in names:
        raise CronError(f'{name}: invalid value "{text}"')
    return names.index(text.upper()) + base


def _parse_field(text, field):
    name, fmin, fmax, _names, _base = field
    is_dow = name == "day of week"
    top = 6 if is_dow else fmax
    if text == "":
        raise CronError(f"{name}: empty field")
    out = set()
    for item in text.split(","):
        if item == "":
            raise CronError(f"{name}: empty list item")
        pieces = item.split("/")
        if len(pieces) > 2:
            raise CronError(f'{name}: too many "/" in "{item}"')
        range_part = pieces[0]
        step = 1
        has_step = len(pieces) == 2
        if has_step:
            if not _DIGITS.fullmatch(pieces[1]) or int(pieces[1]) < 1:
                raise CronError(f'{name}: invalid step "{pieces[1]}"')
            step = int(pieces[1])
        if range_part == "*":
            lo, hi = fmin, top
        elif "-" in range_part:
            bounds = range_part.split("-")
            if len(bounds) != 2 or bounds[0] == "" or bounds[1] == "":
                raise CronError(f'{name}: invalid range "{range_part}"')
            lo = _value(bounds[0], field)
            hi = _value(bounds[1], field)
            if lo > hi:
                raise CronError(f'{name}: inverted range "{range_part}"')
        else:
            lo = _value(range_part, field)
            hi = top if has_step else lo
        for v in range(lo, hi + 1, step):
            out.add(0 if is_dow and v == 7 else v)
    return tuple(sorted(out))


def parse_cron(expression: str) -> ParsedCron:
    if not isinstance(expression, str):
        raise CronError("expression must be a string")
    text = expression.strip()
    if text.startswith("@"):
        alias = ALIASES.get(text.lower())
        if alias is None:
            raise CronError(f"unknown alias {text}")
        text = alias
    parts = text.split()
    if len(parts) != 5:
        raise CronError(f"expected 5 fields, got {len(parts)}")
    minutes, hours, dom, months, dow = (_parse_field(p, f) for p, f in zip(parts, FIELDS))
    return ParsedCron(minutes, hours, dom, months, dow, parts[2].startswith("*"), parts[4].startswith("*"))


TimeLike = Union[datetime, int, float]


def _to_parsed(expression):
    return parse_cron(expression) if isinstance(expression, str) else expression


def _to_dt(value: TimeLike) -> datetime:
    """datetime (naive means UTC) or Unix seconds -> aware UTC datetime."""
    if isinstance(value, datetime):
        return value.replace(tzinfo=UTC) if value.tzinfo is None else value.astimezone(UTC)
    return EPOCH + timedelta(microseconds=round(value * 1_000_000))


def _day_matches(p, y, m, d):
    dow = (datetime(y, m, d).weekday() + 1) % 7
    dom_ok = d in p.days_of_month
    dow_ok = dow in p.days_of_week
    if p.dom_star and p.dow_star:
        return True
    if p.dom_star:
        return dow_ok
    if p.dow_star:
        return dom_ok
    return dom_ok or dow_ok


def matches(expression, when: TimeLike) -> bool:
    p = _to_parsed(expression)
    t = _to_dt(when)
    return (t.minute in p.minutes and t.hour in p.hours and t.month in p.months
            and _day_matches(p, t.year, t.month, t.day))


def next_run(expression, after: TimeLike) -> Optional[datetime]:
    p = _to_parsed(expression)
    t = _to_dt(after).replace(second=0, microsecond=0) + timedelta(minutes=1)
    limit = t.year + 12
    try:
        while t.year <= limit:
            if t.month not in p.months:
                t = datetime(t.year + 1, 1, 1, tzinfo=UTC) if t.month == 12 else datetime(t.year, t.month + 1, 1, tzinfo=UTC)
            elif not _day_matches(p, t.year, t.month, t.day):
                t = t.replace(hour=0, minute=0) + timedelta(days=1)
            elif t.hour not in p.hours:
                t = t.replace(minute=0) + timedelta(hours=1)
            elif t.minute not in p.minutes:
                t = t + timedelta(minutes=1)
            else:
                return t
    except OverflowError:
        return None
    return None


def next_runs(expression, after: TimeLike, count: int) -> list:
    p = _to_parsed(expression)
    out = []
    cursor = _to_dt(after)
    while len(out) < count:
        nxt = next_run(p, cursor)
        if nxt is None:
            break
        out.append(nxt)
        cursor = nxt
    return out


class _Job:
    def __init__(self, name, expression, parsed, fn, overlap, nxt):
        self.name = name
        self.expression = expression
        self.parsed = parsed
        self.fn = fn
        self.overlap = overlap
        self.next = nxt
        self.running = 0
        self.last_run = None
        self.last_error = None
        self.runs = 0
        self.failures = 0
        self.skipped = 0


class Scheduler:
    """Runs jobs on time. Each started job runs in its own thread."""

    def __init__(self, now: Optional[Callable[[], datetime]] = None):
        self._now = now or (lambda: datetime.now(UTC))
        self._jobs = {}
        self._lock = threading.Lock()
        self._stop = None
        self._loop = None
        self._ticks = []

    def schedule(self, name, expression, fn, *, overlap=False):
        with self._lock:
            if name in self._jobs:
                raise DuplicateJobError(f"job {name} already exists")
            parsed = parse_cron(expression)
            self._jobs[name] = _Job(name, expression, parsed, fn, overlap, next_run(parsed, _to_dt(self._now())))

    def unschedule(self, name) -> bool:
        with self._lock:
            return self._jobs.pop(name, None) is not None

    def tick(self):
        current = _to_dt(self._now())
        threads = []
        with self._lock:
            for job in list(self._jobs.values()):
                if job.next is None or job.next > current:
                    continue
                scheduled_for = job.next
                job.next = next_run(job.parsed, max(current, scheduled_for))
                if job.running > 0 and not job.overlap:
                    job.skipped += 1
                    continue
                job.running += 1
                job.runs += 1
                job.last_run = scheduled_for
                thread = threading.Thread(target=self._run, args=(job, JobInfo(scheduled_for, current)), daemon=True)
                threads.append(thread)
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

    def _run(self, job, info):
        error = None
        try:
            job.fn(info)
        except Exception as exc:  # a failing job never takes the scheduler down
            error = str(exc) or type(exc).__name__
        with self._lock:
            if error is not None:
                job.failures += 1
                job.last_error = error
            job.running -= 1

    def list_jobs(self) -> list:
        with self._lock:
            return [JobStatus(j.name, j.expression, j.next, j.running > 0, j.last_run, j.last_error,
                              j.runs, j.failures, j.skipped) for j in self._jobs.values()]

    def start(self, interval: float = 1.0):
        """Call tick() every `interval` seconds on a background thread. Each tick runs in its own thread."""
        with self._lock:
            if self._loop is not None:
                return
            self._stop = threading.Event()
            self._loop = threading.Thread(target=self._run_loop, args=(self._stop, interval), daemon=True)
            loop = self._loop
        loop.start()

    def _run_loop(self, stop, interval):
        while not stop.wait(interval):
            thread = threading.Thread(target=self.tick, daemon=True)
            with self._lock:
                self._ticks = [t for t in self._ticks if t.is_alive()]
                self._ticks.append(thread)
            thread.start()

    def stop(self):
        """Stop the timer and wait for the ticks already in flight."""
        with self._lock:
            loop, stop = self._loop, self._stop
            self._loop = self._stop = None
        if loop is None:
            return
        stop.set()
        loop.join()
        with self._lock:
            ticks, self._ticks = self._ticks, []
        for thread in ticks:
            thread.join()
