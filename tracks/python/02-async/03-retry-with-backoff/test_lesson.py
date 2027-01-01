import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))
from loader import load

lesson = load(__file__)


class Flaky:
    def __init__(self, failures, exc=ConnectionError):
        self.failures = failures
        self.exc = exc
        self.calls = 0

    def __call__(self):
        self.calls += 1
        if self.calls <= self.failures:
            raise self.exc(f"fail {self.calls}")
        return "ok"


class RetryTest(unittest.TestCase):
    def run_retry(self, fn, attempts=5, **kw):
        delays = []
        result = lesson.retry(fn, attempts, 0.1, 1.0, delays.append, lambda: 1.0, **kw)
        return result, delays

    def test_success_first_try_does_not_sleep(self):
        result, delays = self.run_retry(Flaky(0))
        self.assertEqual((result, delays), ("ok", []))

    def test_backoff_doubles_and_is_capped(self):
        result, delays = self.run_retry(Flaky(5), attempts=6)
        self.assertEqual(result, "ok")
        self.assertEqual(delays, [0.1, 0.2, 0.4, 0.8, 1.0])

    def test_jitter_scales_the_delay(self):
        delays = []
        lesson.retry(Flaky(2), 5, 0.1, 1.0, delays.append, lambda: 0.5)
        self.assertEqual(delays, [0.05, 0.1])

    def test_gives_up_with_last_error_and_no_final_sleep(self):
        flaky = Flaky(10)
        delays = []
        with self.assertRaises(ConnectionError) as ctx:
            lesson.retry(flaky, 3, 0.1, 1.0, delays.append, lambda: 1.0)
        self.assertEqual(str(ctx.exception), "fail 3")
        self.assertEqual(flaky.calls, 3)
        self.assertEqual(len(delays), 2)

    def test_non_retryable_errors_propagate_at_once(self):
        flaky = Flaky(5, exc=ValueError)
        delays = []
        with self.assertRaises(ValueError):
            lesson.retry(flaky, 5, 0.1, 1.0, delays.append, lambda: 1.0, retry_on=(ConnectionError,))
        self.assertEqual((flaky.calls, delays), (1, []))


if __name__ == "__main__":
    unittest.main()
