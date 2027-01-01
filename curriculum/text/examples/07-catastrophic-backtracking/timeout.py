# Python's re module has no timeout argument. On Unix, a timer signal can interrupt a running match.
# The re engine checks for pending signals while it backtracks, so the handler runs and can raise.
import re
import signal
import time

hostile = 'a' * 60 + 'b'  # r'^(a+)+$' needs about 2^60 steps on this input
LIMIT_SECONDS = 0.1


class RegexTimeout(Exception):
    pass


def search_with_timeout(pattern, text, seconds=LIMIT_SECONDS):
    # signal.setitimer works only in the main thread of a Unix process (not on Windows).
    def on_alarm(signum, frame):
        raise RegexTimeout()

    previous = signal.signal(signal.SIGALRM, on_alarm)
    signal.setitimer(signal.ITIMER_REAL, seconds)
    try:
        return re.search(pattern, text)
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)  # always cancel the timer
        signal.signal(signal.SIGALRM, previous)


start = time.perf_counter()
try:
    search_with_timeout(r'^(a+)+$', hostile)
    raise AssertionError('the match should have been interrupted')
except RegexTimeout:
    elapsed = (time.perf_counter() - start) * 1000
print(f'signal timeout: stopped after {elapsed:.0f} ms')
assert elapsed < 5000  # a lower bound of 100 ms plus scheduling slack, but nowhere near 2^60 steps

assert search_with_timeout(r'^(a+)+$', 'aaa', 10) is not None  # a normal match still works
print('ok')
