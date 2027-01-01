# Cron parser and job scheduler

Implement the scheduling language that every Unix machine, CI system and cloud scheduler understands, and the engine that runs jobs on time. You parse five-field cron expressions, compute the next run time without scanning minute by minute, and run jobs with overlap protection, failure isolation and sane behavior when the clock jumps.

## Background

A cron expression has five fields separated by whitespace:

```text
minute  hour  day-of-month  month  day-of-week
0-59    0-23  1-31          1-12   0-7   (0 and 7 are Sunday)
```

Each field is a comma-separated list of items:

| Item | Meaning | Example |
|---|---|---|
| `*` | every value in range | `*` |
| `n` | one value | `5` |
| `a-b` | inclusive range | `9-17` |
| `*/s` | every `s`-th value of the whole range | `*/15` in minutes: 0, 15, 30, 45 |
| `a-b/s` | every `s`-th value inside a range | `10-30/10`: 10, 20, 30 |
| `n/s` | from `n` to the end of the range, every `s`-th value | `5/20` in minutes: 5, 25, 45 |

Months accept `JAN`-`DEC` and weekdays `SUN`-`SAT` (any case), also inside ranges (`MON-FRI`). Aliases replace the whole expression: `@yearly` / `@annually` = `0 0 1 1 *`, `@monthly` = `0 0 1 * *`, `@weekly` = `0 0 * * 0`, `@daily` / `@midnight` = `0 0 * * *`, `@hourly` = `0 * * * *`.

**The day-of-month / day-of-week rule.** If **both** fields are restricted (neither starts with `*`), a day matches when **either** one matches (OR). `0 0 13 * FRI` means "midnight on the 13th, and also on every Friday", not "Friday the 13th". If one of the two starts with `*`, only the other applies. This surprising rule comes from the original Vixie cron and every implementation keeps it.

All times in this project are **UTC**. (Time zones and daylight saving make scheduling much harder: a local `02:30` does not exist on spring-forward day and happens twice on fall-back day. Pinning jobs to UTC avoids it.)

**Scheduler semantics** worth getting right:

- *No catch-up.* If the process was paused for an hour, a per-minute job runs once when it wakes up, not sixty times.
- *No overlap* (by default). A job that is still running when its next run is due is skipped, so a slow job cannot pile up copies of itself.
- *Failures are isolated.* A job that throws is recorded and keeps its schedule. It never takes the scheduler down or blocks other jobs.
- *Idempotent ticking.* Calling `tick()` repeatedly within the same minute must not run a job twice.

*Figure: each tick starts every job that is due, skips a job that is still running, and computes the next run from the later of now and the scheduled time, so missed runs collapse into one.*

```mermaid
flowchart TD
    T["tick()"] --> DUE{"next run <= now?"}
    DUE -- "no" --> WAIT["nothing to do"]
    DUE -- "yes" --> RUN{"already running<br>and overlap off?"}
    RUN -- "yes" --> SKIP["skip, count it"]
    RUN -- "no" --> START["start fn, record errors"]
    SKIP --> NEXT["next = nextRun(expr, max(now, scheduledFor))"]
    START --> NEXT
```

## What to build

Node.js: edit `node/starter/index.mjs` (`npm run project -- cron-scheduler`).

1. `CronError` (provided). Thrown for every invalid expression.
2. `parseCron(expression)` returns
   `{ minutes, hours, daysOfMonth, months, daysOfWeek, domStar, dowStar }` where each of the first five is a sorted array of unique numbers (weekday 7 is normalized to 0) and `domStar` / `dowStar` say whether those two fields started with `*`. Whitespace around and between fields is ignored; names are case-insensitive. Reject (with `CronError`): the wrong number of fields, empty items (`1,,2`), values outside the range (`60`, `0` for month), non-numeric junk, a step of `0` or a non-integer step, inverted ranges (`5-2`), unknown aliases or names.
3. `matches(expression, date)` is true when the minute that contains `date` (UTC) fires. Accepts a string or a parsed object.
4. `nextRun(expression, from)` returns the earliest `Date` strictly after `from` (a `Date` or a millisecond number) that matches, with seconds and milliseconds zero; or `null` if there is none within 12 years (for example `0 0 30 2 *`). It must not loop minute by minute: skip whole months, days and hours that cannot match.
5. `nextRuns(expression, from, count)` returns the next `count` run times.
6. `createScheduler({ now = Date.now })` returns:
   - `schedule(name, expression, fn, { overlap = false } = {})`: registers a job (`name` must be unique, `Error` otherwise; invalid expressions throw `CronError` immediately). The first run is `nextRun(expression, now())`.
   - `unschedule(name)` returns whether it existed. A job that is currently running keeps running but is never started again.
   - `tick()` starts every job whose next run time is `<= now()` (in registration order) and resolves when **all jobs started by this call** have finished. `fn({ scheduledFor, now })` receives the `Date` it was scheduled for and the current time (`Date`). Jobs started in one tick run concurrently. A job that is already running when due is skipped (counted in `skipped`) unless `overlap` is true. After a run or a skip, the next run time is computed from `max(now(), scheduledFor)`, so missed runs coalesce into one and a clock that moves backwards cannot produce a duplicate run. A thrown error or rejected promise is recorded and swallowed.
   - `list()` returns `[{ name, expression, nextRun, running, lastRun, lastError, runs, failures, skipped }]` in registration order (`nextRun` and `lastRun` are `Date` or `null`; `lastError` is the error message or `null`; `lastRun` is the `scheduledFor` of the most recent started run).
   - `start({ intervalMs = 1000 })` / `stop()` run `tick()` on a timer.

## Tips

- `Date.UTC`, `getUTCDay()` and friends make UTC arithmetic simple. Build candidate times as `new Date(Date.UTC(y, m, d, h, min))`.
- The next-run search: start at `floor(from to the minute) + 1 minute`. Loop: if the month does not match, jump to the first of the next matching month; else if the day does not match, jump to the next day; else if the hour does not match, jump to the next matching hour; else if the minute does not match, jump to the next matching minute. Each jump is to a later *candidate*, so the loop is short.
- `Date.UTC(y, 12, 1)` rolls over to January of the next year, which saves manual carry logic.
- Keep the job's `running` flag in a `try/finally` so a failure cannot leave it stuck.

## Stretch goals

Seconds and year fields, `L`, `W` and `#` (last day of month, nearest weekday, nth weekday) as in Quartz, a time zone option, persistence of `lastRun` across restarts so a restart can decide to catch up, jitter to avoid every instance firing at second zero, distributed locking so only one instance runs a job (a row with a lease in the kv-store or a database), a run history with durations.
