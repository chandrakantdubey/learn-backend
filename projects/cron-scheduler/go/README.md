# Cron scheduler in Go

Specification: [../README.md](../README.md). Edit the files in `starter/`.

```bash
npm run project -- cron-scheduler --lang go              # your code
npm run project -- cron-scheduler --lang go --reference  # the reference solution
```

The package is `cronscheduler`. The tests run with `-race`.

## API

| Specification (JavaScript) | Go |
|---|---|
| `CronError` | `*CronError` (field `Msg`); test with `errors.As` |
| duplicate job `Error` | `ErrDuplicateJob`, returned wrapped (`fmt.Errorf("%w: %s", ...)`); test with `errors.Is` |
| `parseCron(expression)` | `ParseCron(expression string) (Expression, error)` |
| parsed object | `Expression{Minutes, Hours, DaysOfMonth, Months, DaysOfWeek []int; DomStar, DowStar bool}`, slices sorted and unique |
| `matches(expression, date)` | `Matches(e Expression, t time.Time) bool` |
| `nextRun(expression, from)` | `NextRun(e Expression, from time.Time) (time.Time, bool)`; the bool is false when there is no run within 12 years |
| `nextRuns(expression, from, count)` | `NextRuns(e Expression, from time.Time, count int) []time.Time` (never nil) |
| `createScheduler({ now })` | `NewScheduler(now func() time.Time) *Scheduler`; a nil `now` means `time.Now` |
| `schedule(name, expression, fn, { overlap })` | `(*Scheduler).Schedule(name, expression string, fn JobFunc, opts ...Option) error`; option `WithOverlap()` |
| `fn({ scheduledFor, now })` | `type JobFunc func(JobInfo) error`, `JobInfo{ScheduledFor, Now time.Time}` |
| `unschedule(name)` | `Unschedule(name string) bool` |
| `tick()` | `Tick()` (blocking) |
| `list()` | `List() []JobStatus` |
| `start({ intervalMs })` / `stop()` | `Start(interval time.Duration)` / `Stop()` |

`JobStatus` has `Name`, `Expression`, `NextRun`, `Running`, `LastRun`, `LastError`, `Runs`, `Failures`, `Skipped`. Where JavaScript uses `null`, Go uses the zero value: `NextRun` and `LastRun` are `time.Time{}` (test with `IsZero`), `LastError` is `""`.

## Notes

- `ParseCron` returns a `*CronError` (build it with the provided `cronErr`) for every invalid expression. There is no "not a string" case in Go. Values too large for `int` are also invalid.
- `Matches` and `NextRun` convert their argument to UTC. `NextRun` returns UTC times with zero seconds and nanoseconds.
- `Tick` starts one goroutine per due job, in registration order, and returns after `sync.WaitGroup.Wait()` for the jobs it started. Do not hold the scheduler's mutex while a job runs, and update `running`, `failures` and `lastError` in one critical section.
- A job reports failure by returning an error. A panic in a job is also recovered and recorded (`"panic: ..."`) so that it cannot kill the process or leave `running` stuck.
- `Start` runs a `time.Ticker` loop in a goroutine and calls `Tick` in a new goroutine for each tick, so a slow job does not delay the timer. `Stop` closes a channel, waits for the loop and for the ticks in flight, and is safe to call when not started or twice.
- The tests inject the clock as a mutex-protected value, and wait on channels with timeouts instead of sleeping.
- The starter gives you `CronError`, `Expression`, `JobInfo`, `JobFunc`, `JobStatus`, `Option` and `NewScheduler`. The `job` struct is a minimal placeholder: add the fields you need.
