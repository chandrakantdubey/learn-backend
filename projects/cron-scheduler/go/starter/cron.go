// Package cronscheduler parses five-field cron expressions, computes run
// times, and runs jobs with overlap protection. All times are UTC.
package cronscheduler

import (
	"errors"
	"fmt"
	"sync"
	"time"
)

// CronError is returned for every invalid cron expression.
type CronError struct{ Msg string }

func (e *CronError) Error() string { return e.Msg }

func cronErr(format string, args ...any) error {
	return &CronError{Msg: fmt.Sprintf(format, args...)}
}

// ErrDuplicateJob is returned by Schedule when the name is already taken.
var ErrDuplicateJob = errors.New("job already exists")

// Expression is a parsed cron expression. Every slice is sorted and unique;
// weekday 7 is normalized to 0.
type Expression struct {
	Minutes     []int
	Hours       []int
	DaysOfMonth []int
	Months      []int
	DaysOfWeek  []int
	DomStar     bool
	DowStar     bool
}

// ParseCron parses a five-field expression or an alias such as @daily.
// Every failure is a *CronError (use cronErr).
func ParseCron(expression string) (Expression, error) {
	panic("TODO: ParseCron")
}

// Matches reports whether the minute containing t (in UTC) fires.
func Matches(e Expression, t time.Time) bool {
	panic("TODO: Matches")
}

// NextRun returns the earliest matching minute strictly after from, with
// seconds and nanoseconds zero. ok is false when there is none within 12 years.
func NextRun(e Expression, from time.Time) (next time.Time, ok bool) {
	panic("TODO: NextRun")
}

// NextRuns returns up to count consecutive run times after from.
func NextRuns(e Expression, from time.Time, count int) []time.Time {
	panic("TODO: NextRuns")
}

// JobInfo is passed to every job run.
type JobInfo struct {
	ScheduledFor time.Time
	Now          time.Time
}

// JobFunc is a job. A returned error or a panic is recorded, never propagated.
type JobFunc func(JobInfo) error

// JobStatus is a snapshot of one job. NextRun and LastRun are the zero time
// when there is none; LastError is "" when no run has failed.
type JobStatus struct {
	Name       string
	Expression string
	NextRun    time.Time
	Running    bool
	LastRun    time.Time
	LastError  string
	Runs       int
	Failures   int
	Skipped    int
}

// Option configures Schedule.
type Option func(*job)

// WithOverlap lets a job start again while a previous run is still going.
func WithOverlap() Option { return func(j *job) { j.overlap = true } }

// job is the scheduler's internal record. Add the fields you need.
type job struct {
	name, expression string
	fn               JobFunc
	overlap          bool
}

// Scheduler runs jobs on time. Every started job runs in its own goroutine.
type Scheduler struct {
	now func() time.Time
	mu  sync.Mutex
}

// NewScheduler creates a scheduler. A nil now uses time.Now.
func NewScheduler(now func() time.Time) *Scheduler {
	if now == nil {
		now = time.Now
	}
	return &Scheduler{now: now}
}

// Schedule registers a job. The name must be unique (ErrDuplicateJob wrapped
// with %w) and the expression valid (*CronError).
func (s *Scheduler) Schedule(name, expression string, fn JobFunc, opts ...Option) error {
	panic("TODO: Schedule")
}

// Unschedule removes a job and reports whether it existed. A run in progress
// continues but the job never starts again.
func (s *Scheduler) Unschedule(name string) bool {
	panic("TODO: Unschedule")
}

// Tick starts every job that is due, in registration order, each in its own
// goroutine, and returns when all jobs started by this call have finished.
func (s *Scheduler) Tick() {
	panic("TODO: Tick")
}

// List returns a snapshot of every job in registration order.
func (s *Scheduler) List() []JobStatus {
	panic("TODO: List")
}

// Start calls Tick every interval on a background goroutine. Each tick runs in
// its own goroutine. Starting twice is a no-op.
func (s *Scheduler) Start(interval time.Duration) {
	panic("TODO: Start")
}

// Stop halts the timer and waits for the ticks already in flight. Stopping an
// idle scheduler is a no-op.
func (s *Scheduler) Stop() {
	panic("TODO: Stop")
}
