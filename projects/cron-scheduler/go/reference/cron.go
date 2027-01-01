// Package cronscheduler parses five-field cron expressions, computes run
// times, and runs jobs with overlap protection. All times are UTC.
package cronscheduler

import (
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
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

var aliases = map[string]string{
	"@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0",
	"@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *",
}

var monthNames = []string{"JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"}
var dayNames = []string{"SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"}

type field struct {
	name     string
	min, max int
	names    []string
	nameBase int
}

var fields = [5]field{
	{"minute", 0, 59, nil, 0},
	{"hour", 0, 23, nil, 0},
	{"day of month", 1, 31, nil, 0},
	{"month", 1, 12, monthNames, 1},
	{"day of week", 0, 7, dayNames, 0},
}

func isDigits(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

func value(text string, f field) (int, error) {
	if isDigits(text) {
		n, err := strconv.Atoi(text)
		if err != nil || n < f.min || n > f.max {
			return 0, cronErr("%s: %s is outside %d-%d", f.name, text, f.min, f.max)
		}
		return n, nil
	}
	upper := strings.ToUpper(text)
	for i, n := range f.names {
		if n == upper {
			return i + f.nameBase, nil
		}
	}
	return 0, cronErr("%s: invalid value %q", f.name, text)
}

func parseField(text string, f field) ([]int, error) {
	if text == "" {
		return nil, cronErr("%s: empty field", f.name)
	}
	isDow := f.name == "day of week"
	top := f.max
	if isDow {
		top = 6
	}
	set := map[int]bool{}
	for _, item := range strings.Split(text, ",") {
		if item == "" {
			return nil, cronErr("%s: empty list item", f.name)
		}
		pieces := strings.Split(item, "/")
		if len(pieces) > 2 {
			return nil, cronErr("%s: too many \"/\" in %q", f.name, item)
		}
		rangePart := pieces[0]
		step := 1
		hasStep := len(pieces) == 2
		if hasStep {
			n, err := strconv.Atoi(pieces[1])
			if !isDigits(pieces[1]) || err != nil || n < 1 {
				return nil, cronErr("%s: invalid step %q", f.name, pieces[1])
			}
			step = n
		}
		var lo, hi int
		var err error
		switch {
		case rangePart == "*":
			lo, hi = f.min, top
		case strings.Contains(rangePart, "-"):
			bounds := strings.Split(rangePart, "-")
			if len(bounds) != 2 || bounds[0] == "" || bounds[1] == "" {
				return nil, cronErr("%s: invalid range %q", f.name, rangePart)
			}
			if lo, err = value(bounds[0], f); err != nil {
				return nil, err
			}
			if hi, err = value(bounds[1], f); err != nil {
				return nil, err
			}
			if lo > hi {
				return nil, cronErr("%s: inverted range %q", f.name, rangePart)
			}
		default:
			if lo, err = value(rangePart, f); err != nil {
				return nil, err
			}
			hi = lo
			if hasStep {
				hi = top
			}
		}
		for v := lo; v <= hi; v += step {
			if isDow && v == 7 {
				set[0] = true
			} else {
				set[v] = true
			}
		}
	}
	out := make([]int, 0, len(set))
	for v := range set {
		out = append(out, v)
	}
	sort.Ints(out)
	return out, nil
}

// ParseCron parses a five-field expression or an alias such as @daily.
func ParseCron(expression string) (Expression, error) {
	text := strings.TrimSpace(expression)
	if strings.HasPrefix(text, "@") {
		alias, ok := aliases[strings.ToLower(text)]
		if !ok {
			return Expression{}, cronErr("unknown alias %s", text)
		}
		text = alias
	}
	parts := strings.Fields(text)
	if len(parts) != 5 {
		return Expression{}, cronErr("expected 5 fields, got %d", len(parts))
	}
	var lists [5][]int
	for i, p := range parts {
		l, err := parseField(p, fields[i])
		if err != nil {
			return Expression{}, err
		}
		lists[i] = l
	}
	return Expression{
		Minutes: lists[0], Hours: lists[1], DaysOfMonth: lists[2], Months: lists[3], DaysOfWeek: lists[4],
		DomStar: strings.HasPrefix(parts[2], "*"), DowStar: strings.HasPrefix(parts[4], "*"),
	}, nil
}

func contains(list []int, v int) bool {
	i := sort.SearchInts(list, v)
	return i < len(list) && list[i] == v
}

func (e Expression) dayMatches(t time.Time) bool {
	domOK := contains(e.DaysOfMonth, t.Day())
	dowOK := contains(e.DaysOfWeek, int(t.Weekday()))
	switch {
	case e.DomStar && e.DowStar:
		return true
	case e.DomStar:
		return dowOK
	case e.DowStar:
		return domOK
	}
	return domOK || dowOK
}

// Matches reports whether the minute containing t (in UTC) fires.
func Matches(e Expression, t time.Time) bool {
	t = t.UTC()
	return contains(e.Minutes, t.Minute()) && contains(e.Hours, t.Hour()) &&
		contains(e.Months, int(t.Month())) && e.dayMatches(t)
}

// NextRun returns the earliest matching minute strictly after from, with
// seconds and nanoseconds zero. ok is false when there is none within 12 years.
func NextRun(e Expression, from time.Time) (next time.Time, ok bool) {
	t := from.UTC().Truncate(time.Minute).Add(time.Minute)
	limit := t.Year() + 12
	for t.Year() <= limit {
		switch {
		case !contains(e.Months, int(t.Month())):
			t = time.Date(t.Year(), t.Month()+1, 1, 0, 0, 0, 0, time.UTC)
		case !e.dayMatches(t):
			t = time.Date(t.Year(), t.Month(), t.Day()+1, 0, 0, 0, 0, time.UTC)
		case !contains(e.Hours, t.Hour()):
			t = time.Date(t.Year(), t.Month(), t.Day(), t.Hour()+1, 0, 0, 0, time.UTC)
		case !contains(e.Minutes, t.Minute()):
			t = t.Add(time.Minute)
		default:
			return t, true
		}
	}
	return time.Time{}, false
}

// NextRuns returns up to count consecutive run times after from.
func NextRuns(e Expression, from time.Time, count int) []time.Time {
	out := []time.Time{}
	cursor := from
	for len(out) < count {
		next, ok := NextRun(e, cursor)
		if !ok {
			break
		}
		out = append(out, next)
		cursor = next
	}
	return out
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

type job struct {
	name, expression string
	parsed           Expression
	fn               JobFunc
	overlap          bool
	next             time.Time
	hasNext          bool
	running          int
	lastRun          time.Time
	lastError        string
	runs, failures   int
	skipped          int
}

// Scheduler runs jobs on time. Every started job runs in its own goroutine.
type Scheduler struct {
	now func() time.Time

	mu    sync.Mutex
	jobs  []*job
	stop  chan struct{}
	loop  sync.WaitGroup
	ticks sync.WaitGroup
}

// NewScheduler creates a scheduler. A nil now uses time.Now.
func NewScheduler(now func() time.Time) *Scheduler {
	if now == nil {
		now = time.Now
	}
	return &Scheduler{now: now}
}

func (s *Scheduler) find(name string) int {
	for i, j := range s.jobs {
		if j.name == name {
			return i
		}
	}
	return -1
}

// Schedule registers a job. The name must be unique (ErrDuplicateJob) and the
// expression valid (*CronError).
func (s *Scheduler) Schedule(name, expression string, fn JobFunc, opts ...Option) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.find(name) >= 0 {
		return fmt.Errorf("%w: %s", ErrDuplicateJob, name)
	}
	parsed, err := ParseCron(expression)
	if err != nil {
		return err
	}
	j := &job{name: name, expression: expression, parsed: parsed, fn: fn}
	for _, o := range opts {
		o(j)
	}
	j.next, j.hasNext = NextRun(parsed, s.now())
	s.jobs = append(s.jobs, j)
	return nil
}

// Unschedule removes a job and reports whether it existed. A run in progress
// continues but the job never starts again.
func (s *Scheduler) Unschedule(name string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	i := s.find(name)
	if i < 0 {
		return false
	}
	s.jobs = append(s.jobs[:i:i], s.jobs[i+1:]...)
	return true
}

type started struct {
	j    *job
	info JobInfo
}

// Tick starts every job that is due, in registration order, each in its own
// goroutine, and returns when all jobs started by this call have finished.
func (s *Scheduler) Tick() {
	current := s.now().UTC()
	var runs []started
	s.mu.Lock()
	for _, j := range s.jobs {
		if !j.hasNext || j.next.After(current) {
			continue
		}
		scheduledFor := j.next
		base := current
		if scheduledFor.After(base) {
			base = scheduledFor
		}
		j.next, j.hasNext = NextRun(j.parsed, base)
		if j.running > 0 && !j.overlap {
			j.skipped++
			continue
		}
		j.running++
		j.runs++
		j.lastRun = scheduledFor
		runs = append(runs, started{j, JobInfo{ScheduledFor: scheduledFor, Now: current}})
	}
	s.mu.Unlock()

	var wg sync.WaitGroup
	for _, r := range runs {
		wg.Add(1)
		go func(r started) {
			defer wg.Done()
			s.run(r.j, r.info)
		}(r)
	}
	wg.Wait()
}

func (s *Scheduler) run(j *job, info JobInfo) {
	msg := ""
	failed := false
	func() {
		defer func() {
			if r := recover(); r != nil {
				failed, msg = true, fmt.Sprint("panic: ", r)
			}
		}()
		if err := j.fn(info); err != nil {
			failed, msg = true, err.Error()
			if msg == "" {
				msg = "error"
			}
		}
	}()
	s.mu.Lock()
	defer s.mu.Unlock()
	if failed {
		j.failures++
		j.lastError = msg
	}
	j.running--
}

// List returns a snapshot of every job in registration order.
func (s *Scheduler) List() []JobStatus {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]JobStatus, 0, len(s.jobs))
	for _, j := range s.jobs {
		st := JobStatus{Name: j.name, Expression: j.expression, Running: j.running > 0, LastRun: j.lastRun,
			LastError: j.lastError, Runs: j.runs, Failures: j.failures, Skipped: j.skipped}
		if j.hasNext {
			st.NextRun = j.next
		}
		out = append(out, st)
	}
	return out
}

// Start calls Tick every interval on a background goroutine. Each tick runs in
// its own goroutine, so a slow job does not delay the timer. Starting twice is a no-op.
func (s *Scheduler) Start(interval time.Duration) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.stop != nil {
		return
	}
	stop := make(chan struct{})
	s.stop = stop
	s.loop.Add(1)
	go func() {
		defer s.loop.Done()
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		for {
			select {
			case <-stop:
				return
			case <-ticker.C:
				s.ticks.Add(1)
				go func() {
					defer s.ticks.Done()
					s.Tick()
				}()
			}
		}
	}()
}

// Stop halts the timer and waits for the ticks already in flight. Stopping an
// idle scheduler is a no-op.
func (s *Scheduler) Stop() {
	s.mu.Lock()
	stop := s.stop
	s.stop = nil
	s.mu.Unlock()
	if stop == nil {
		return
	}
	close(stop)
	s.loop.Wait()
	s.ticks.Wait()
}
