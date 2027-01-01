package cronscheduler

import (
	"errors"
	"fmt"
	"reflect"
	"sort"
	"strings"
	"sync"
	"testing"
	"time"
)

const wait = 5 * time.Second // upper bound when waiting on another goroutine

func at(s string) time.Time {
	for _, layout := range []string{time.RFC3339Nano} {
		if t, err := time.Parse(layout, s); err == nil {
			return t
		}
	}
	panic("bad time " + s)
}

func iso(t time.Time) string {
	if t.IsZero() {
		return ""
	}
	return t.UTC().Format("2006-01-02T15:04")
}

func isos(ts []time.Time) []string {
	out := []string{}
	for _, t := range ts {
		out = append(out, iso(t))
	}
	return out
}

func rng(a, b, step int) []int {
	out := []int{}
	for v := a; v <= b; v += step {
		out = append(out, v)
	}
	return out
}

func mustParse(t *testing.T, s string) Expression {
	t.Helper()
	e, err := ParseCron(s)
	if err != nil {
		t.Fatalf("ParseCron(%q): %v", s, err)
	}
	return e
}

func next(t *testing.T, expr, from string) string {
	t.Helper()
	r, ok := NextRun(mustParse(t, expr), at(from))
	if !ok {
		return "<none>"
	}
	return iso(r)
}

func eq(t *testing.T, got, want any, msg ...any) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Errorf("%s\n got: %#v\nwant: %#v", fmt.Sprint(msg...), got, want)
	}
}

// ------------------------------------------------------------------ parsing

func TestParseWildcardsExpandToFullRanges(t *testing.T) {
	defer guard(t)
	eq(t, mustParse(t, "* * * * *"), Expression{
		Minutes: rng(0, 59, 1), Hours: rng(0, 23, 1), DaysOfMonth: rng(1, 31, 1), Months: rng(1, 12, 1),
		DaysOfWeek: rng(0, 6, 1), DomStar: true, DowStar: true,
	})
}

func TestParseListsRangesAndNames(t *testing.T) {
	defer guard(t)
	eq(t, mustParse(t, "0,30 9-17 1,15 JAN-MAR MON-FRI"), Expression{
		Minutes: []int{0, 30}, Hours: rng(9, 17, 1), DaysOfMonth: []int{1, 15}, Months: []int{1, 2, 3},
		DaysOfWeek: []int{1, 2, 3, 4, 5},
	})
	p := mustParse(t, "0 0 * mar,dec sun,sat")
	eq(t, p.Months, []int{3, 12})
	eq(t, p.DaysOfWeek, []int{0, 6})
	eq(t, mustParse(t, "0 0 * * Wed").DaysOfWeek, []int{3})
}

func TestParseSteps(t *testing.T) {
	defer guard(t)
	cases := []struct {
		expr string
		got  func(Expression) []int
		want []int
	}{
		{"*/15 * * * *", func(e Expression) []int { return e.Minutes }, []int{0, 15, 30, 45}},
		{"10-30/10 * * * *", func(e Expression) []int { return e.Minutes }, []int{10, 20, 30}},
		{"5/20 * * * *", func(e Expression) []int { return e.Minutes }, []int{5, 25, 45}},
		{"0 */6 * * *", func(e Expression) []int { return e.Hours }, []int{0, 6, 12, 18}},
		{"0 0 */10 * *", func(e Expression) []int { return e.DaysOfMonth }, []int{1, 11, 21, 31}},
		{"0 0 * */4 *", func(e Expression) []int { return e.Months }, []int{1, 5, 9}},
		{"0 0 * * */2", func(e Expression) []int { return e.DaysOfWeek }, []int{0, 2, 4, 6}},
		{"0,10-20/5,59 * * * *", func(e Expression) []int { return e.Minutes }, []int{0, 10, 15, 20, 59}},
	}
	for _, c := range cases {
		eq(t, c.got(mustParse(t, c.expr)), c.want, c.expr)
	}
}

func TestParseSundayIs0Or7DuplicatesCollapseOutputIsSorted(t *testing.T) {
	defer guard(t)
	eq(t, mustParse(t, "0 0 * * 7").DaysOfWeek, []int{0})
	eq(t, mustParse(t, "0 0 * * 0,7").DaysOfWeek, []int{0})
	eq(t, mustParse(t, "0 0 * * 5-7").DaysOfWeek, []int{0, 5, 6})
	eq(t, mustParse(t, "30,5,30,5 * * * *").Minutes, []int{5, 30})
}

func TestParseDomAndDowStarFlags(t *testing.T) {
	defer guard(t)
	for expr, want := range map[string][2]bool{"0 0 13 * FRI": {false, false}, "0 0 * * FRI": {true, false}, "0 0 */2 * 1": {true, false}} {
		p := mustParse(t, expr)
		eq(t, [2]bool{p.DomStar, p.DowStar}, want, expr)
	}
}

func TestParseAliasesAndWhitespace(t *testing.T) {
	defer guard(t)
	for alias, expr := range map[string]string{
		"@hourly": "0 * * * *", "@daily": "0 0 * * *", "@MIDNIGHT": "0 0 * * *", "@weekly": "0 0 * * 0",
		"@monthly": "0 0 1 * *", "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "  0   12 \t * * 1  ": "0 12 * * 1",
	} {
		eq(t, mustParse(t, alias), mustParse(t, expr), alias)
	}
}

func TestParseRejectsInvalidExpressionsWithCronError(t *testing.T) {
	defer guard(t)
	bad := []string{
		"", "   ", "* * * *", "* * * * * *", "60 * * * *", "* 24 * * *", "* * 0 * *", "* * 32 * *", "* * * 0 *", "* * * 13 *", "* * * * 8",
		"5-2 * * * *", "*/0 * * * *", "*/-1 * * * *", "*/1.5 * * * *", "1,,2 * * * *", ",1 * * * *", "1, * * * *", "a * * * *", "1-2-3 * * * *",
		"*/2/3 * * * *", "@reboot", "@nope", "1- * * * *", "-5 * * * *", "* * * FOO *", "* * * * MONDAY", "* * * * JAN", "* * * MON *", "1-70 * * * *",
		"0 0 * * 9-10", "5/0 * * * *", "*/ * * * *", "99999999999999999999 * * * *",
	}
	for _, expr := range bad {
		_, err := ParseCron(expr)
		var ce *CronError
		if !errors.As(err, &ce) {
			t.Errorf("ParseCron(%q): want *CronError, got %v", expr, err)
		}
	}
}

// ------------------------------------------------------------------ matching and next run

func TestMatchesUsesTheMinuteInUTC(t *testing.T) {
	defer guard(t)
	check := func(expr, when string, want bool, msg string) {
		t.Helper()
		if got := Matches(mustParse(t, expr), at(when)); got != want {
			t.Errorf("Matches(%q, %s) = %v, want %v %s", expr, when, got, want, msg)
		}
	}
	check("30 9 * * *", "2024-03-10T09:30:45Z", true, "")
	check("30 9 * * *", "2024-03-10T09:31:00Z", false, "")
	check("0 0 13 * FRI", "2024-01-13T00:00:00Z", true, "the 13th, a Saturday")
	check("0 0 13 * FRI", "2024-01-12T00:00:00Z", true, "a Friday, the 12th")
	check("0 0 13 * FRI", "2024-01-14T00:00:00Z", false, "")
	check("*/5 * * * *", "2024-01-01T00:10:00Z", true, "")
	// 11:30 at +02:00 is 09:30 UTC
	check("30 9 * * *", "2024-03-10T11:30:00+02:00", true, "other zones are converted")
}

func TestNextRunIsStrictlyAfterTheStartingMinuteSecondsDropped(t *testing.T) {
	defer guard(t)
	eq(t, next(t, "* * * * *", "2024-01-01T12:00:30Z"), "2024-01-01T12:01")
	eq(t, next(t, "* * * * *", "2024-01-01T12:00:00Z"), "2024-01-01T12:01")
	eq(t, next(t, "* * * * *", "2024-01-01T12:00:59.999Z"), "2024-01-01T12:01")
	r, _ := NextRun(mustParse(t, "* * * * *"), at("2024-01-01T12:00:30.5Z"))
	if r.Second() != 0 || r.Nanosecond() != 0 {
		t.Errorf("seconds not dropped: %v", r)
	}
	if r.Location() != time.UTC {
		t.Errorf("result should be in UTC, got %v", r.Location())
	}
}

func TestNextRunMinuteAndHourFields(t *testing.T) {
	defer guard(t)
	for _, c := range [][3]string{
		{"*/15 * * * *", "2024-01-01T12:07:00Z", "2024-01-01T12:15"},
		{"*/15 * * * *", "2024-01-01T12:45:00Z", "2024-01-01T13:00"},
		{"30 9 * * *", "2024-01-01T10:00:00Z", "2024-01-02T09:30"},
		{"30 9 * * *", "2024-01-01T09:00:00Z", "2024-01-01T09:30"},
		{"0 */6 * * *", "2024-01-01T23:59:00Z", "2024-01-02T00:00"},
		{"@hourly", "2024-01-01T23:30:00Z", "2024-01-02T00:00"},
	} {
		eq(t, next(t, c[0], c[1]), c[2], c[0], " from ", c[1])
	}
}

func TestNextRunDayMonthAndYearRollovers(t *testing.T) {
	defer guard(t)
	for _, c := range [][3]string{
		{"0 0 1 * *", "2024-01-15T00:00:00Z", "2024-02-01T00:00"},
		{"0 0 1 * *", "2024-12-31T23:59:59Z", "2025-01-01T00:00"},
		{"@yearly", "2024-06-01T00:00:00Z", "2025-01-01T00:00"},
		{"0 0 * 3 *", "2024-03-31T00:00:00Z", "2025-03-01T00:00"},
		{"0 12 31 * *", "2024-01-31T12:00:00Z", "2024-03-31T12:00"}, // February has no 31st
		{"0 0 31 * *", "2024-04-01T00:00:00Z", "2024-05-31T00:00"},  // April has no 31st
	} {
		eq(t, next(t, c[0], c[1]), c[2], c[0], " from ", c[1])
	}
}

func TestNextRunWeekdays(t *testing.T) {
	defer guard(t)
	eq(t, next(t, "0 9 * * MON-FRI", "2024-01-05T10:00:00Z"), "2024-01-08T09:00", "Friday 10:00 -> Monday")
	eq(t, next(t, "0 0 * * 0", "2024-01-01T00:00:00Z"), "2024-01-07T00:00")
	eq(t, next(t, "0 0 * * 7", "2024-01-01T00:00:00Z"), "2024-01-07T00:00")
	eq(t, next(t, "@weekly", "2024-01-07T00:00:00Z"), "2024-01-14T00:00")
}

func TestNextRunDomOrDowWhenBothAreRestricted(t *testing.T) {
	defer guard(t)
	eq(t, isos(NextRuns(mustParse(t, "0 0 13 * FRI"), at("2023-12-31T00:00:00Z"), 5)),
		[]string{"2024-01-05T00:00", "2024-01-12T00:00", "2024-01-13T00:00", "2024-01-19T00:00", "2024-01-26T00:00"})
	eq(t, isos(NextRuns(mustParse(t, "0 0 1,15 * *"), at("2024-01-01T00:00:00Z"), 3)),
		[]string{"2024-01-15T00:00", "2024-02-01T00:00", "2024-02-15T00:00"})
	// a field that starts with * is "unrestricted" for this rule, so */10 in day-of-month leaves only Mondays
	eq(t, isos(NextRuns(mustParse(t, "0 0 */10 * MON"), at("2024-01-01T00:00:00Z"), 4)),
		[]string{"2024-01-08T00:00", "2024-01-15T00:00", "2024-01-22T00:00", "2024-01-29T00:00"})
}

func TestNextRunLeapDaysAndImpossibleDates(t *testing.T) {
	defer guard(t)
	eq(t, next(t, "0 0 29 2 *", "2024-03-01T00:00:00Z"), "2028-02-29T00:00")
	eq(t, next(t, "0 0 29 2 *", "2024-01-01T00:00:00Z"), "2024-02-29T00:00")
	eq(t, next(t, "0 0 30 2 *", "2024-01-01T00:00:00Z"), "<none>")
	eq(t, next(t, "0 0 31 4 *", "2024-01-01T00:00:00Z"), "<none>")
}

func TestNextRunSkipsAheadInsteadOfScanningEveryMinute(t *testing.T) {
	defer guard(t)
	started := time.Now()
	eq(t, next(t, "0 0 29 2 *", "2096-03-01T00:00:00Z"), "2104-02-29T00:00", "the year 2100 is not a leap year")
	eq(t, next(t, "0 0 30 2 *", "2024-01-01T00:00:00Z"), "<none>")
	if d := time.Since(started); d > 200*time.Millisecond {
		t.Errorf("took %v", d)
	}
	t0 := time.Now()
	cursor := at("2024-01-01T00:00:00Z")
	e := mustParse(t, "*/5 * * * *")
	for i := 0; i < 10_000; i++ {
		cursor, _ = NextRun(e, cursor)
	}
	eq(t, iso(cursor), "2024-02-04T17:20")
	if d := time.Since(t0); d > 1500*time.Millisecond {
		t.Errorf("10,000 calls took %v", d)
	}
}

func TestNextRunsReturnsConsecutiveRunsAndStopsEarly(t *testing.T) {
	defer guard(t)
	eq(t, isos(NextRuns(mustParse(t, "*/20 * * * *"), at("2024-01-01T00:00:00Z"), 4)),
		[]string{"2024-01-01T00:20", "2024-01-01T00:40", "2024-01-01T01:00", "2024-01-01T01:20"})
	eq(t, len(NextRuns(mustParse(t, "0 0 30 2 *"), at("2024-01-01T00:00:00Z"), 3)), 0)
	eq(t, len(NextRuns(mustParse(t, "* * * * *"), at("2024-01-01T00:00:00Z"), 0)), 0)
}

// ------------------------------------------------------------------ scheduler

type clock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *clock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *clock) Set(s string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = at(s)
}

type harness struct {
	t     *testing.T
	s     *Scheduler
	clock *clock
	done  []chan struct{}
}

func setup(t *testing.T) *harness {
	t.Helper()
	c := &clock{t: at("2024-01-01T12:00:30Z")}
	h := &harness{t: t, s: NewScheduler(c.Now), clock: c}
	t.Cleanup(func() {
		// Stop must work even when the implementation panics; never let cleanup hang.
		defer func() { _ = recover() }()
		h.s.Stop()
	})
	return h
}

func (h *harness) schedule(name, expr string, fn JobFunc, opts ...Option) {
	h.t.Helper()
	if err := h.s.Schedule(name, expr, fn, opts...); err != nil {
		h.t.Fatalf("Schedule(%s): %v", name, err)
	}
}

// tickAsync runs Tick in a goroutine and returns a channel closed when it returns.
func (h *harness) tickAsync() <-chan struct{} {
	done := make(chan struct{})
	go func() {
		defer close(done)
		h.s.Tick()
	}()
	return done
}

func waitFor(t *testing.T, what string, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(wait)
	for time.Now().Before(deadline) {
		if cond() {
			return
		}
		time.Sleep(time.Millisecond)
	}
	t.Fatalf("timed out waiting for %s", what)
}

func waitDone(t *testing.T, what string, ch <-chan struct{}) {
	t.Helper()
	select {
	case <-ch:
	case <-time.After(wait):
		t.Fatalf("timed out waiting for %s", what)
	}
}

func isClosed(ch <-chan struct{}) bool {
	select {
	case <-ch:
		return true
	default:
		return false
	}
}

type counter struct {
	mu sync.Mutex
	n  int
}

func (c *counter) inc() { c.mu.Lock(); c.n++; c.mu.Unlock() }
func (c *counter) get() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.n
}

func TestSchedulerJobRunsWhenDueWithScheduledAndCurrentTimes(t *testing.T) {
	defer guard(t)
	h := setup(t)
	type call struct{ scheduledFor, now string }
	var calls []call
	h.schedule("every-minute", "* * * * *", func(info JobInfo) error {
		calls = append(calls, call{iso(info.ScheduledFor), info.Now.UTC().Format(time.RFC3339)})
		return nil
	})
	jobs := h.s.List()
	eq(t, len(jobs), 1)
	eq(t, []any{jobs[0].Name, jobs[0].Expression, iso(jobs[0].NextRun), jobs[0].Runs}, []any{"every-minute", "* * * * *", "2024-01-01T12:01", 0})
	h.s.Tick()
	eq(t, len(calls), 0, "not due yet")
	h.clock.Set("2024-01-01T12:01:05Z")
	h.s.Tick()
	eq(t, calls, []call{{"2024-01-01T12:01", "2024-01-01T12:01:05Z"}})
	j := h.s.List()[0]
	eq(t, []any{iso(j.NextRun), iso(j.LastRun), j.Runs, j.Failures, j.Skipped, j.Running, j.LastError},
		[]any{"2024-01-01T12:02", "2024-01-01T12:01", 1, 0, 0, false, ""})
}

func TestSchedulerTickingRepeatedlyWithinTheSameMinuteNeverRunsTwice(t *testing.T) {
	defer guard(t)
	h := setup(t)
	var runs counter
	h.schedule("job", "* * * * *", func(JobInfo) error { runs.inc(); return nil })
	h.clock.Set("2024-01-01T12:01:00Z")
	for i := 0; i < 5; i++ {
		h.s.Tick()
	}
	eq(t, runs.get(), 1)
	h.clock.Set("2024-01-01T12:01:59Z")
	h.s.Tick()
	eq(t, runs.get(), 1)
	h.clock.Set("2024-01-01T12:02:00Z")
	h.s.Tick()
	eq(t, runs.get(), 2)
}

func TestSchedulerMissedRunsCoalesceIntoASingleRun(t *testing.T) {
	defer guard(t)
	h := setup(t)
	var seen []string
	h.schedule("job", "* * * * *", func(info JobInfo) error { seen = append(seen, iso(info.ScheduledFor)); return nil })
	h.clock.Set("2024-01-01T12:10:10Z")
	h.s.Tick()
	eq(t, seen, []string{"2024-01-01T12:01"})
	eq(t, iso(h.s.List()[0].NextRun), "2024-01-01T12:11")
	h.s.Tick()
	eq(t, len(seen), 1)
}

func TestSchedulerClockMovingBackwardsCausesNoDuplicateRuns(t *testing.T) {
	defer guard(t)
	h := setup(t)
	var runs counter
	h.schedule("job", "* * * * *", func(JobInfo) error { runs.inc(); return nil })
	step := func(now string, want int, msg string) {
		t.Helper()
		h.clock.Set(now)
		h.s.Tick()
		eq(t, runs.get(), want, msg)
	}
	step("2024-01-01T12:05:00Z", 1, "")
	step("2024-01-01T12:03:00Z", 1, "")
	step("2024-01-01T12:05:40Z", 1, "12:05 already ran")
	step("2024-01-01T12:06:00Z", 2, "")
}

func TestSchedulerJobsDueInTheSameTickStartConcurrently(t *testing.T) {
	defer guard(t)
	h := setup(t)
	var mu sync.Mutex
	var log []string
	add := func(s string) { mu.Lock(); log = append(log, s); mu.Unlock() }
	snapshot := func() []string {
		mu.Lock()
		defer mu.Unlock()
		out := append([]string(nil), log...)
		sort.Strings(out)
		return out
	}
	gate := make(chan struct{})
	job := func(name string) JobFunc {
		return func(JobInfo) error {
			add(name + " start")
			<-gate
			add(name + " end")
			return nil
		}
	}
	h.schedule("a", "* * * * *", job("a"))
	h.schedule("b", "* * * * *", job("b"))
	h.schedule("later", "5 * * * *", func(JobInfo) error { add("later"); return nil })
	t.Cleanup(func() {
		select {
		case <-gate:
		default:
			close(gate)
		}
	})
	h.clock.Set("2024-01-01T12:01:00Z")
	ticking := h.tickAsync()
	waitFor(t, "both jobs to start", func() bool { return len(snapshot()) == 2 })
	eq(t, snapshot(), []string{"a start", "b start"}, "b started while a was still running")
	running := []bool{}
	for _, j := range h.s.List() {
		running = append(running, j.Running)
	}
	eq(t, running, []bool{true, true, false})
	if isClosed(ticking) {
		t.Error("Tick returned while its jobs were still running")
	}
	close(gate)
	waitDone(t, "Tick", ticking)
	eq(t, snapshot(), []string{"a end", "a start", "b end", "b start"})
	for _, j := range h.s.List() {
		if j.Running {
			t.Errorf("%s still running", j.Name)
		}
	}
}

func TestSchedulerRunningJobIsSkippedUnlessOverlapIsAllowed(t *testing.T) {
	defer guard(t)
	h := setup(t)
	var mu sync.Mutex
	started := map[string]int{}
	get := func(k string) int { mu.Lock(); defer mu.Unlock(); return started[k] }
	gate := make(chan struct{})
	t.Cleanup(func() {
		select {
		case <-gate:
		default:
			close(gate)
		}
	})
	slow := func(key string) JobFunc {
		return func(JobInfo) error {
			mu.Lock()
			started[key]++
			mu.Unlock()
			<-gate
			return nil
		}
	}
	h.schedule("strict", "* * * * *", slow("strict"))
	h.schedule("overlapping", "* * * * *", slow("overlapping"), WithOverlap())
	h.clock.Set("2024-01-01T12:01:00Z")
	first := h.tickAsync()
	waitFor(t, "first runs", func() bool { return get("strict") == 1 && get("overlapping") == 1 })
	h.clock.Set("2024-01-01T12:02:00Z")
	second := h.tickAsync()
	waitFor(t, "overlapping job to start again", func() bool { return get("overlapping") == 2 })
	waitFor(t, "strict job to be skipped", func() bool { return h.s.List()[0].Skipped == 1 })
	eq(t, []int{get("strict"), get("overlapping")}, []int{1, 2})
	l := h.s.List()
	strict, overlapping := l[0], l[1]
	eq(t, []int{strict.Skipped, strict.Runs, overlapping.Skipped, overlapping.Runs}, []int{1, 1, 0, 2})
	eq(t, iso(strict.NextRun), "2024-01-01T12:03", "a skipped run still advances the schedule")
	close(gate)
	waitDone(t, "first tick", first)
	waitDone(t, "second tick", second)

	// all runs finished: the strict job runs again (its gate is closed, so it returns at once)
	h.clock.Set("2024-01-01T12:03:00Z")
	h.s.Tick()
	eq(t, get("strict"), 2, "runs again once the previous run has finished")
}

func TestSchedulerFailingJobsAreRecordedAndKeepTheirSchedule(t *testing.T) {
	defer guard(t)
	h := setup(t)
	var ok counter
	h.schedule("returns-error", "* * * * *", func(JobInfo) error { return errors.New("boom") })
	h.schedule("slow-error", "* * * * *", func(JobInfo) error { time.Sleep(time.Millisecond); return errors.New("later boom") })
	h.schedule("panics", "* * * * *", func(JobInfo) error { panic("kaput") })
	h.schedule("healthy", "* * * * *", func(JobInfo) error { ok.inc(); return nil })
	h.clock.Set("2024-01-01T12:01:00Z")
	h.s.Tick()
	h.clock.Set("2024-01-01T12:02:00Z")
	h.s.Tick() // must not panic
	jobs := map[string]JobStatus{}
	for _, j := range h.s.List() {
		jobs[j.Name] = j
	}
	eq(t, []any{jobs["returns-error"].Failures, jobs["returns-error"].LastError, jobs["returns-error"].Runs}, []any{2, "boom", 2})
	eq(t, []any{jobs["slow-error"].Failures, jobs["slow-error"].LastError}, []any{2, "later boom"})
	eq(t, jobs["panics"].Failures, 2)
	if !strings.Contains(jobs["panics"].LastError, "kaput") {
		t.Errorf("panic value missing from LastError %q", jobs["panics"].LastError)
	}
	eq(t, []any{jobs["healthy"].Failures, jobs["healthy"].LastError, ok.get()}, []any{0, "", 2})
	if jobs["returns-error"].Running || jobs["panics"].Running {
		t.Error("a failed job is stuck in the running state")
	}
}

func TestSchedulerValidatesNamesAndExpressionsUnscheduleRemovesJobs(t *testing.T) {
	defer guard(t)
	h := setup(t)
	var runs counter
	h.schedule("job", "* * * * *", func(JobInfo) error { runs.inc(); return nil })
	err := h.s.Schedule("job", "* * * * *", func(JobInfo) error { return nil })
	var ce *CronError
	if !errors.Is(err, ErrDuplicateJob) || errors.As(err, &ce) {
		t.Errorf("duplicate name: want ErrDuplicateJob (not a CronError), got %v", err)
	}
	err = h.s.Schedule("bad", "61 * * * *", func(JobInfo) error { return nil })
	if !errors.As(err, &ce) {
		t.Errorf("invalid expression: want *CronError, got %v", err)
	}
	l := h.s.List()
	eq(t, len(l), 1)
	eq(t, l[0].Name, "job")
	eq(t, h.s.Unschedule("job"), true)
	eq(t, h.s.Unschedule("job"), false)
	h.clock.Set("2024-01-01T12:05:00Z")
	h.s.Tick()
	eq(t, runs.get(), 0)
	h.schedule("job", "@hourly", func(JobInfo) error { runs.inc(); return nil })
	h.clock.Set("2024-01-01T13:00:00Z")
	h.s.Tick()
	eq(t, runs.get(), 1)
}

func TestSchedulerJobsThatCanNeverRunHaveNoNextRun(t *testing.T) {
	defer guard(t)
	h := setup(t)
	var runs counter
	h.schedule("never", "0 0 30 2 *", func(JobInfo) error { runs.inc(); return nil })
	if !h.s.List()[0].NextRun.IsZero() {
		t.Errorf("NextRun should be the zero time, got %v", h.s.List()[0].NextRun)
	}
	h.clock.Set("2030-01-01T00:00:00Z")
	h.s.Tick()
	eq(t, runs.get(), 0)
}

func TestSchedulerUnschedulingARunningJobLetsItFinishButNeverStartsItAgain(t *testing.T) {
	defer guard(t)
	h := setup(t)
	started := make(chan struct{})
	release := make(chan struct{})
	var finished counter
	t.Cleanup(func() {
		select {
		case <-release:
		default:
			close(release)
		}
	})
	h.schedule("job", "* * * * *", func(JobInfo) error {
		close(started)
		<-release
		finished.inc()
		return nil
	})
	h.clock.Set("2024-01-01T12:01:00Z")
	ticking := h.tickAsync()
	waitDone(t, "the job to start", started)
	h.s.Unschedule("job")
	close(release)
	waitDone(t, "Tick", ticking)
	eq(t, finished.get(), 1)
	h.clock.Set("2024-01-01T12:02:00Z")
	h.s.Tick()
	eq(t, len(h.s.List()), 0)
}

func TestSchedulerStartTicksOnATimerAndStopHaltsIt(t *testing.T) {
	defer guard(t)
	h := setup(t)
	var runs counter
	ran := make(chan struct{}, 16)
	h.schedule("job", "* * * * *", func(JobInfo) error { runs.inc(); ran <- struct{}{}; return nil })
	h.s.Start(5 * time.Millisecond)
	h.s.Start(5 * time.Millisecond) // a second Start is a no-op
	select {
	case <-ran:
		t.Fatal("job ran before it was due")
	case <-time.After(30 * time.Millisecond):
	}
	h.clock.Set("2024-01-01T12:01:00Z")
	select {
	case <-ran:
	case <-time.After(wait):
		t.Fatal("the timer did not tick")
	}
	h.s.Stop()
	eq(t, runs.get(), 1)
	h.clock.Set("2024-01-01T12:02:00Z")
	time.Sleep(30 * time.Millisecond)
	eq(t, runs.get(), 1)
	h.s.Stop() // stopping twice is fine
}
