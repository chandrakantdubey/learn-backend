# Cron scheduler in Python

Specification: [../README.md](../README.md). Edit `starter/cron_scheduler.py`.

```bash
npm run project -- cron-scheduler --lang python              # your code
npm run project -- cron-scheduler --lang python --reference  # the reference solution
```

## API

Standard library only. All times are UTC.

| Specification (JavaScript) | Python |
|---|---|
| `CronError` | `CronError(ValueError)` |
| duplicate job `Error` | `DuplicateJobError(Exception)`, not a `CronError` |
| `parseCron(expression)` | `parse_cron(expression) -> ParsedCron` |
| `{ minutes, hours, daysOfMonth, months, daysOfWeek, domStar, dowStar }` | frozen dataclass `ParsedCron(minutes, hours, days_of_month, months, days_of_week, dom_star, dow_star)`; the first five are sorted tuples of unique ints |
| `matches(expression, date)` | `matches(expression, when) -> bool` |
| `nextRun(expression, from)` | `next_run(expression, after) -> datetime or None` |
| `nextRuns(expression, from, count)` | `next_runs(expression, after, count) -> list[datetime]` |
| `createScheduler({ now })` | `Scheduler(now=None)`; `now` is a callable returning a `datetime` (default: current UTC time) |
| `schedule(name, expression, fn, { overlap })` | `schedule(name, expression, fn, *, overlap=False)` |
| `unschedule(name)` | `unschedule(name) -> bool` |
| `tick()` | `tick()` (blocking) |
| `list()` | `list_jobs() -> list[JobStatus]` |
| `start({ intervalMs })` / `stop()` | `start(interval=1.0)` (seconds) / `stop()` |

- `expression` arguments accept a string or a `ParsedCron`. `parse_cron` raises `CronError` for any invalid expression, including a value that is not a `str`.
- A time argument (`when`, `after`) is an aware `datetime` (converted to UTC), a naive `datetime` (taken as UTC), or an `int`/`float` Unix timestamp **in seconds** (what `time.time()` returns). Results are aware UTC `datetime` values with zero seconds and microseconds.
- `next_run` returns `None` when no run exists within 12 years. `next_runs` stops early in that case.
- `fn(info)` receives `JobInfo(scheduled_for, now)`, both aware UTC datetimes. `JobStatus` has `name`, `expression`, `next_run`, `running`, `last_run`, `last_error`, `runs`, `failures`, `skipped`.
- A job that raises an `Exception` is recorded (`last_error` is `str(exc)`, or the exception type name when the message is empty) and swallowed. `BaseException` subclasses such as `KeyboardInterrupt` are not caught.

## Concurrency model

The scheduler uses threads, not `asyncio`. Jobs are plain functions.

- `tick()` starts one thread per due job, in registration order, and returns when all threads it started have finished. Jobs started in one tick run concurrently.
- Protect shared state with one `threading.Lock`. Do not hold it while a job runs. Update `running`, `failures` and `last_error` together in one critical section so `list_jobs()` never shows a half-finished run.
- `start(interval)` launches a timer thread that starts a `tick()` thread every `interval` seconds, so a slow job never delays the timer. A second `start()` is a no-op. `stop()` stops the timer and joins the ticks in flight; calling it twice is fine.
- Tests use daemon threads and `threading.Event` gates so that a failing implementation cannot keep the interpreter alive.

## Notes

- `datetime` supports years 1 to 9999. Catch `OverflowError` in `next_run` if you search that far.
- `datetime.weekday()` counts Monday as 0. Cron counts Sunday as 0: use `(d.weekday() + 1) % 7`.
- Use `re.fullmatch(r"[0-9]+", text)` for numbers: `str.isdigit()` accepts Unicode digits that `int()` may treat differently.
