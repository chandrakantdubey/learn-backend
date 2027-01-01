import os
import sys
import threading
import time
import unittest
from datetime import datetime, timezone

TARGET = "reference" if os.environ.get("PROJECT_TARGET") == "reference" else "starter"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", TARGET))
import cron_scheduler as m  # noqa: E402

WAIT = 5  # upper bound for waiting on another thread; only reached when something is broken


def at(text):
    return datetime.fromisoformat(text.replace("Z", "+00:00"))


def ms(text):
    return int(at(text).timestamp() * 1000)


def iso(d):
    return None if d is None else d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M")


def rng(a, b, step=1):
    return tuple(range(a, b + 1, step))


def parsed(**kw):
    return m.ParsedCron(**kw)


class Clock:
    def __init__(self, text):
        self.t = at(text)

    def __call__(self):
        return self.t

    def set(self, text):
        self.t = at(text)


class ParsingTests(unittest.TestCase):
    def test_wildcards_expand_to_the_full_ranges(self):
        self.assertEqual(m.parse_cron("* * * * *"), parsed(
            minutes=rng(0, 59), hours=rng(0, 23), days_of_month=rng(1, 31), months=rng(1, 12),
            days_of_week=rng(0, 6), dom_star=True, dow_star=True))

    def test_lists_ranges_and_names(self):
        self.assertEqual(m.parse_cron("0,30 9-17 1,15 JAN-MAR MON-FRI"), parsed(
            minutes=(0, 30), hours=rng(9, 17), days_of_month=(1, 15), months=(1, 2, 3),
            days_of_week=(1, 2, 3, 4, 5), dom_star=False, dow_star=False))
        self.assertEqual(m.parse_cron("0 0 * mar,dec sun,sat").months, (3, 12))
        self.assertEqual(m.parse_cron("0 0 * mar,dec sun,sat").days_of_week, (0, 6))
        self.assertEqual(m.parse_cron("0 0 * * Wed").days_of_week, (3,))

    def test_steps(self):
        self.assertEqual(m.parse_cron("*/15 * * * *").minutes, (0, 15, 30, 45))
        self.assertEqual(m.parse_cron("10-30/10 * * * *").minutes, (10, 20, 30))
        self.assertEqual(m.parse_cron("5/20 * * * *").minutes, (5, 25, 45))
        self.assertEqual(m.parse_cron("0 */6 * * *").hours, (0, 6, 12, 18))
        self.assertEqual(m.parse_cron("0 0 */10 * *").days_of_month, (1, 11, 21, 31))
        self.assertEqual(m.parse_cron("0 0 * */4 *").months, (1, 5, 9))
        self.assertEqual(m.parse_cron("0 0 * * */2").days_of_week, (0, 2, 4, 6))
        self.assertEqual(m.parse_cron("0,10-20/5,59 * * * *").minutes, (0, 10, 15, 20, 59))

    def test_sunday_is_0_or_7_duplicates_collapse_output_is_sorted(self):
        self.assertEqual(m.parse_cron("0 0 * * 7").days_of_week, (0,))
        self.assertEqual(m.parse_cron("0 0 * * 0,7").days_of_week, (0,))
        self.assertEqual(m.parse_cron("0 0 * * 5-7").days_of_week, (0, 5, 6))
        self.assertEqual(m.parse_cron("30,5,30,5 * * * *").minutes, (5, 30))

    def test_day_of_month_and_day_of_week_star_flags(self):
        both = m.parse_cron("0 0 13 * FRI")
        self.assertEqual((both.dom_star, both.dow_star), (False, False))
        p = m.parse_cron("0 0 * * FRI")
        self.assertEqual((p.dom_star, p.dow_star), (True, False))
        p = m.parse_cron("0 0 */2 * 1")
        self.assertEqual((p.dom_star, p.dow_star), (True, False))

    def test_aliases_and_whitespace(self):
        for alias, expr in [("@hourly", "0 * * * *"), ("@daily", "0 0 * * *"), ("@MIDNIGHT", "0 0 * * *"),
                            ("@weekly", "0 0 * * 0"), ("@monthly", "0 0 1 * *"), ("@yearly", "0 0 1 1 *"),
                            ("@annually", "0 0 1 1 *")]:
            self.assertEqual(m.parse_cron(alias), m.parse_cron(expr), alias)
        self.assertEqual(m.parse_cron("  0   12 \t * * 1  "), m.parse_cron("0 12 * * 1"))

    def test_rejects_invalid_expressions_with_cron_error(self):
        bad = [
            "", "   ", "* * * *", "* * * * * *", "60 * * * *", "* 24 * * *", "* * 0 * *", "* * 32 * *", "* * * 0 *",
            "* * * 13 *", "* * * * 8", "5-2 * * * *", "*/0 * * * *", "*/-1 * * * *", "*/1.5 * * * *", "1,,2 * * * *",
            ",1 * * * *", "1, * * * *", "a * * * *", "1-2-3 * * * *", "*/2/3 * * * *", "@reboot", "@nope", "1- * * * *",
            "-5 * * * *", "* * * FOO *", "* * * * MONDAY", "* * * * JAN", "* * * MON *", "1-70 * * * *",
            "0 0 * * 9-10", "5/0 * * * *", "*/ * * * *",
        ]
        for expr in bad:
            with self.subTest(expr=expr):
                with self.assertRaises(m.CronError):
                    m.parse_cron(expr)
        for not_string in (None, 5, {}):
            with self.subTest(value=not_string):
                with self.assertRaises(m.CronError):
                    m.parse_cron(not_string)


class NextRunTests(unittest.TestCase):
    def test_matches_the_minute_containing_the_date_is_tested_in_utc(self):
        self.assertTrue(m.matches("30 9 * * *", at("2024-03-10T09:30:45Z")))
        self.assertFalse(m.matches("30 9 * * *", at("2024-03-10T09:31:00Z")))
        self.assertTrue(m.matches("0 0 13 * FRI", at("2024-01-13T00:00:00Z")), "the 13th, a Saturday")
        self.assertTrue(m.matches("0 0 13 * FRI", at("2024-01-12T00:00:00Z")), "a Friday, the 12th")
        self.assertFalse(m.matches("0 0 13 * FRI", at("2024-01-14T00:00:00Z")))
        self.assertTrue(m.matches(m.parse_cron("*/5 * * * *"), at("2024-01-01T00:10:00Z").timestamp()))

    def test_matches_converts_other_zones_to_utc(self):
        local = datetime.fromisoformat("2024-03-10T11:30:00+02:00")
        self.assertTrue(m.matches("30 9 * * *", local))

    def test_next_run_is_strictly_after_the_starting_minute_seconds_dropped(self):
        self.assertEqual(iso(m.next_run("* * * * *", at("2024-01-01T12:00:30Z"))), "2024-01-01T12:01")
        self.assertEqual(iso(m.next_run("* * * * *", at("2024-01-01T12:00:00Z"))), "2024-01-01T12:01")
        self.assertEqual(iso(m.next_run("* * * * *", at("2024-01-01T12:00:59.999Z"))), "2024-01-01T12:01")
        r = m.next_run("* * * * *", at("2024-01-01T12:00:30Z"))
        self.assertEqual((r.second, r.microsecond), (0, 0))
        self.assertIsInstance(m.next_run("* * * * *", at("2024-01-01T12:00:30Z").timestamp()), datetime)

    def test_minute_and_hour_fields(self):
        cases = [
            ("*/15 * * * *", "2024-01-01T12:07:00Z", "2024-01-01T12:15"),
            ("*/15 * * * *", "2024-01-01T12:45:00Z", "2024-01-01T13:00"),
            ("30 9 * * *", "2024-01-01T10:00:00Z", "2024-01-02T09:30"),
            ("30 9 * * *", "2024-01-01T09:00:00Z", "2024-01-01T09:30"),
            ("0 */6 * * *", "2024-01-01T23:59:00Z", "2024-01-02T00:00"),
            ("@hourly", "2024-01-01T23:30:00Z", "2024-01-02T00:00"),
        ]
        for expr, start, want in cases:
            with self.subTest(expr=expr, start=start):
                self.assertEqual(iso(m.next_run(expr, at(start))), want)

    def test_day_month_and_year_rollovers(self):
        cases = [
            ("0 0 1 * *", "2024-01-15T00:00:00Z", "2024-02-01T00:00"),
            ("0 0 1 * *", "2024-12-31T23:59:59Z", "2025-01-01T00:00"),
            ("@yearly", "2024-06-01T00:00:00Z", "2025-01-01T00:00"),
            ("0 0 * 3 *", "2024-03-31T00:00:00Z", "2025-03-01T00:00"),
            ("0 12 31 * *", "2024-01-31T12:00:00Z", "2024-03-31T12:00"),  # February has no 31st
            ("0 0 31 * *", "2024-04-01T00:00:00Z", "2024-05-31T00:00"),  # April has no 31st
        ]
        for expr, start, want in cases:
            with self.subTest(expr=expr, start=start):
                self.assertEqual(iso(m.next_run(expr, at(start))), want)

    def test_weekdays(self):
        self.assertEqual(iso(m.next_run("0 9 * * MON-FRI", at("2024-01-05T10:00:00Z"))), "2024-01-08T09:00", "Friday 10:00 -> Monday")
        self.assertEqual(iso(m.next_run("0 0 * * 0", at("2024-01-01T00:00:00Z"))), "2024-01-07T00:00")
        self.assertEqual(iso(m.next_run("0 0 * * 7", at("2024-01-01T00:00:00Z"))), "2024-01-07T00:00")
        self.assertEqual(iso(m.next_run("@weekly", at("2024-01-07T00:00:00Z"))), "2024-01-14T00:00")

    def test_day_of_month_or_day_of_week_when_both_are_restricted(self):
        runs = [iso(r) for r in m.next_runs("0 0 13 * FRI", at("2023-12-31T00:00:00Z"), 5)]
        self.assertEqual(runs, ["2024-01-05T00:00", "2024-01-12T00:00", "2024-01-13T00:00", "2024-01-19T00:00", "2024-01-26T00:00"])
        self.assertEqual([iso(r) for r in m.next_runs("0 0 1,15 * *", at("2024-01-01T00:00:00Z"), 3)],
                         ["2024-01-15T00:00", "2024-02-01T00:00", "2024-02-15T00:00"])
        # a field that starts with * is "unrestricted" for this rule, so */10 in day-of-month leaves only Mondays
        self.assertEqual([iso(r) for r in m.next_runs("0 0 */10 * MON", at("2024-01-01T00:00:00Z"), 4)],
                         ["2024-01-08T00:00", "2024-01-15T00:00", "2024-01-22T00:00", "2024-01-29T00:00"])

    def test_leap_days_and_impossible_dates(self):
        self.assertEqual(iso(m.next_run("0 0 29 2 *", at("2024-03-01T00:00:00Z"))), "2028-02-29T00:00")
        self.assertEqual(iso(m.next_run("0 0 29 2 *", at("2024-01-01T00:00:00Z"))), "2024-02-29T00:00")
        self.assertIsNone(m.next_run("0 0 30 2 *", at("2024-01-01T00:00:00Z")))
        self.assertIsNone(m.next_run("0 0 31 4 *", at("2024-01-01T00:00:00Z")))

    def test_skips_ahead_instead_of_scanning_every_minute(self):
        started = time.perf_counter()
        self.assertEqual(iso(m.next_run("0 0 29 2 *", at("2096-03-01T00:00:00Z"))), "2104-02-29T00:00", "the year 2100 is not a leap year")
        self.assertIsNone(m.next_run("0 0 30 2 *", at("2024-01-01T00:00:00Z")))
        elapsed = time.perf_counter() - started
        self.assertLess(elapsed, 0.2, f"took {elapsed * 1000:.0f} ms")
        t0 = time.perf_counter()
        cursor = at("2024-01-01T00:00:00Z")
        p = m.parse_cron("*/5 * * * *")
        for _ in range(10_000):
            cursor = m.next_run(p, cursor)
        self.assertEqual(iso(cursor), "2024-02-04T17:20")
        elapsed = time.perf_counter() - t0
        self.assertLess(elapsed, 3, f"10,000 calls took {elapsed * 1000:.0f} ms")

    def test_next_runs_returns_consecutive_runs_and_stops_early(self):
        self.assertEqual([iso(r) for r in m.next_runs("*/20 * * * *", at("2024-01-01T00:00:00Z"), 4)],
                         ["2024-01-01T00:20", "2024-01-01T00:40", "2024-01-01T01:00", "2024-01-01T01:20"])
        self.assertEqual(m.next_runs("0 0 30 2 *", at("2024-01-01T00:00:00Z"), 3), [])
        self.assertEqual(m.next_runs("* * * * *", at("2024-01-01T00:00:00Z"), 0), [])


class SchedulerTests(unittest.TestCase):
    def setUp(self):
        self.clock = Clock("2024-01-01T12:00:30Z")
        self.scheduler = m.Scheduler(now=self.clock)
        self.addCleanup(self._cleanup)
        self.threads = []
        self.gates = []

    def _cleanup(self):
        for gate in self.gates:
            gate.set()
        for t in self.threads:
            t.join(WAIT)
        try:
            self.scheduler.stop()
        except NotImplementedError:
            pass

    def gate(self):
        g = threading.Event()
        self.gates.append(g)
        return g

    def tick_in_thread(self):
        t = threading.Thread(target=self.scheduler.tick, daemon=True)
        self.threads.append(t)
        t.start()
        return t

    def wait_for(self, predicate, what="condition"):
        deadline = time.monotonic() + WAIT
        while time.monotonic() < deadline:
            if predicate():
                return
            time.sleep(0.001)
        self.fail(f"timed out waiting for {what}")

    def test_a_job_runs_when_it_becomes_due_with_the_scheduled_and_current_times(self):
        calls = []
        self.scheduler.schedule("every-minute", "* * * * *", lambda info: calls.append((iso(info.scheduled_for), info.now.isoformat())))
        self.assertEqual([(j.name, j.expression, iso(j.next_run), j.runs) for j in self.scheduler.list_jobs()],
                         [("every-minute", "* * * * *", "2024-01-01T12:01", 0)])
        self.scheduler.tick()
        self.assertEqual(calls, [], "not due yet")
        self.clock.set("2024-01-01T12:01:05Z")
        self.scheduler.tick()
        self.assertEqual(calls, [("2024-01-01T12:01", "2024-01-01T12:01:05+00:00")])
        (job,) = self.scheduler.list_jobs()
        self.assertEqual((iso(job.next_run), iso(job.last_run), job.runs, job.failures, job.skipped, job.running, job.last_error),
                         ("2024-01-01T12:02", "2024-01-01T12:01", 1, 0, 0, False, None))

    def test_ticking_repeatedly_within_the_same_minute_never_runs_a_job_twice(self):
        runs = []
        self.scheduler.schedule("job", "* * * * *", lambda info: runs.append(1))
        self.clock.set("2024-01-01T12:01:00Z")
        for _ in range(5):
            self.scheduler.tick()
        self.assertEqual(len(runs), 1)
        self.clock.set("2024-01-01T12:01:59Z")
        self.scheduler.tick()
        self.assertEqual(len(runs), 1)
        self.clock.set("2024-01-01T12:02:00Z")
        self.scheduler.tick()
        self.assertEqual(len(runs), 2)

    def test_missed_runs_coalesce_into_a_single_run(self):
        seen = []
        self.scheduler.schedule("job", "* * * * *", lambda info: seen.append(iso(info.scheduled_for)))
        self.clock.set("2024-01-01T12:10:10Z")
        self.scheduler.tick()
        self.assertEqual(seen, ["2024-01-01T12:01"])
        self.assertEqual(iso(self.scheduler.list_jobs()[0].next_run), "2024-01-01T12:11")
        self.scheduler.tick()
        self.assertEqual(len(seen), 1)

    def test_a_clock_that_moves_backwards_does_not_cause_duplicate_runs(self):
        runs = []
        self.scheduler.schedule("job", "* * * * *", lambda info: runs.append(1))
        self.clock.set("2024-01-01T12:05:00Z")
        self.scheduler.tick()
        self.assertEqual(len(runs), 1)
        self.clock.set("2024-01-01T12:03:00Z")
        self.scheduler.tick()
        self.assertEqual(len(runs), 1)
        self.clock.set("2024-01-01T12:05:40Z")
        self.scheduler.tick()
        self.assertEqual(len(runs), 1, "12:05 already ran")
        self.clock.set("2024-01-01T12:06:00Z")
        self.scheduler.tick()
        self.assertEqual(len(runs), 2)

    def test_jobs_due_in_the_same_tick_start_concurrently(self):
        log = []
        gate = self.gate()

        def job(name):
            def run(info):
                log.append(f"{name} start")
                self.assertTrue(gate.wait(WAIT))
                log.append(f"{name} end")
            return run

        self.scheduler.schedule("a", "* * * * *", job("a"))
        self.scheduler.schedule("b", "* * * * *", job("b"))
        self.scheduler.schedule("later", "5 * * * *", lambda info: log.append("later"))
        self.clock.set("2024-01-01T12:01:00Z")
        ticking = self.tick_in_thread()
        self.wait_for(lambda: len(log) == 2, "both jobs to start")
        self.assertEqual(sorted(log), ["a start", "b start"], "b started while a was still running")
        self.assertEqual([j.running for j in self.scheduler.list_jobs()], [True, True, False])
        self.assertTrue(ticking.is_alive(), "tick waits for the jobs it started")
        gate.set()
        ticking.join(WAIT)
        self.assertFalse(ticking.is_alive())
        self.assertEqual(sorted(log), ["a end", "a start", "b end", "b start"])
        self.assertEqual([j.running for j in self.scheduler.list_jobs()], [False, False, False])

    def test_a_running_job_is_skipped_when_due_again_unless_overlap_is_allowed(self):
        gate = self.gate()
        started = {"strict": 0, "overlapping": 0}

        def slow(key):
            def run(info):
                started[key] += 1
                gate.wait(WAIT)
            return run

        self.scheduler.schedule("strict", "* * * * *", slow("strict"))
        self.scheduler.schedule("overlapping", "* * * * *", slow("overlapping"), overlap=True)
        self.clock.set("2024-01-01T12:01:00Z")
        first = self.tick_in_thread()
        self.wait_for(lambda: started == {"strict": 1, "overlapping": 1}, "the first run of each job")
        self.clock.set("2024-01-01T12:02:00Z")
        second = self.tick_in_thread()
        self.wait_for(lambda: started["overlapping"] == 2, "the overlapping job to start again")
        self.wait_for(lambda: self.scheduler.list_jobs()[0].skipped == 1, "the strict job to be skipped")
        self.assertEqual(started, {"strict": 1, "overlapping": 2})
        strict, overlapping = self.scheduler.list_jobs()
        self.assertEqual((strict.skipped, strict.runs, overlapping.skipped, overlapping.runs), (1, 1, 0, 2))
        self.assertEqual(iso(strict.next_run), "2024-01-01T12:03", "a skipped run still advances the schedule")
        gate.set()
        first.join(WAIT)
        second.join(WAIT)
        self.assertFalse(first.is_alive() or second.is_alive())
        gate2 = self.gate()
        gate.clear()
        self.clock.set("2024-01-01T12:03:00Z")
        third = self.tick_in_thread()
        self.wait_for(lambda: started["strict"] == 2, "the strict job to run again after finishing")
        gate.set()
        gate2.set()
        third.join(WAIT)

    def test_failing_jobs_are_recorded_never_raised_and_keep_their_schedule(self):
        ok = []

        def sync_raise(info):
            raise RuntimeError("boom")

        def later_raise(info):
            time.sleep(0.001)
            raise TypeError("later boom")

        def no_message(info):
            raise KeyError()

        self.scheduler.schedule("sync-raise", "* * * * *", sync_raise)
        self.scheduler.schedule("later-raise", "* * * * *", later_raise)
        self.scheduler.schedule("no-message", "* * * * *", no_message)
        self.scheduler.schedule("healthy", "* * * * *", lambda info: ok.append(1))
        self.clock.set("2024-01-01T12:01:00Z")
        self.scheduler.tick()
        self.clock.set("2024-01-01T12:02:00Z")
        self.scheduler.tick()  # must not raise
        jobs = {j.name: j for j in self.scheduler.list_jobs()}
        self.assertEqual((jobs["sync-raise"].failures, jobs["sync-raise"].last_error, jobs["sync-raise"].runs), (2, "boom", 2))
        self.assertEqual((jobs["later-raise"].failures, jobs["later-raise"].last_error), (2, "later boom"))
        self.assertEqual(jobs["no-message"].last_error, "KeyError", "an exception without a message is recorded by type name")
        self.assertEqual((jobs["healthy"].failures, jobs["healthy"].last_error, len(ok)), (0, None, 2))
        self.assertFalse(jobs["sync-raise"].running, "a failed job is not stuck in the running state")

    def test_schedule_validates_names_and_expressions_unschedule_removes_jobs(self):
        runs = []
        self.scheduler.schedule("job", "* * * * *", lambda info: runs.append(1))
        with self.assertRaises(m.DuplicateJobError) as ctx:
            self.scheduler.schedule("job", "* * * * *", lambda info: None)
        self.assertNotIsInstance(ctx.exception, m.CronError)
        with self.assertRaises(m.CronError):
            self.scheduler.schedule("bad", "61 * * * *", lambda info: None)
        self.assertEqual([j.name for j in self.scheduler.list_jobs()], ["job"])
        self.assertTrue(self.scheduler.unschedule("job"))
        self.assertFalse(self.scheduler.unschedule("job"))
        self.clock.set("2024-01-01T12:05:00Z")
        self.scheduler.tick()
        self.assertEqual(len(runs), 0)
        self.scheduler.schedule("job", "@hourly", lambda info: runs.append(1))
        self.clock.set("2024-01-01T13:00:00Z")
        self.scheduler.tick()
        self.assertEqual(len(runs), 1)

    def test_jobs_that_can_never_run_have_no_next_run_and_never_fire(self):
        runs = []
        self.scheduler.schedule("never", "0 0 30 2 *", lambda info: runs.append(1))
        self.assertIsNone(self.scheduler.list_jobs()[0].next_run)
        self.clock.set("2030-01-01T00:00:00Z")
        self.scheduler.tick()
        self.assertEqual(runs, [])

    def test_unscheduling_a_running_job_lets_it_finish_but_never_starts_it_again(self):
        gate = self.gate()
        state = {"started": False, "finished": False}

        def job(info):
            state["started"] = True
            gate.wait(WAIT)
            state["finished"] = True

        self.scheduler.schedule("job", "* * * * *", job)
        self.clock.set("2024-01-01T12:01:00Z")
        ticking = self.tick_in_thread()
        self.wait_for(lambda: state["started"], "the job to start")
        self.scheduler.unschedule("job")
        gate.set()
        ticking.join(WAIT)
        self.assertTrue(state["finished"])
        self.clock.set("2024-01-01T12:02:00Z")
        self.scheduler.tick()
        self.assertEqual(self.scheduler.list_jobs(), [])

    def test_start_ticks_on_a_timer_and_stop_halts_it(self):
        runs = []
        ran = threading.Event()

        def job(info):
            runs.append(1)
            ran.set()

        self.scheduler.schedule("job", "* * * * *", job)
        self.scheduler.start(interval=0.005)
        self.scheduler.start(interval=0.005)  # a second start is a no-op
        self.assertFalse(ran.wait(0.03), "not due yet")
        self.assertEqual(len(runs), 0)
        self.clock.set("2024-01-01T12:01:00Z")
        self.assertTrue(ran.wait(WAIT), "the timer should have ticked")
        self.scheduler.stop()
        self.assertEqual(len(runs), 1)
        self.clock.set("2024-01-01T12:02:00Z")
        time.sleep(0.03)
        self.assertEqual(len(runs), 1)
        self.scheduler.stop()  # stopping twice is fine


if __name__ == "__main__":
    unittest.main()
