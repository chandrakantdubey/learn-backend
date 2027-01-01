# Measure what one system call costs next to one ordinary function call.
# getppid() is the classic probe: it does almost no work in the kernel, so the time is the cost of crossing.
import os
import time

N = 200_000


def noop(x):
    return x + 1


sink = 0
t0 = time.perf_counter_ns()
for _ in range(N):
    sink += os.getppid()  # one getppid(2) per iteration
syscall_ns = (time.perf_counter_ns() - t0) / N

t0 = time.perf_counter_ns()
for _ in range(N):
    sink = noop(sink)
call_ns = (time.perf_counter_ns() - t0) / N

print(f"getppid() via os.getppid: {syscall_ns:.0f} ns per call")
print(f"plain function call     : {call_ns:.1f} ns per call")
assert sink != 0
assert 0 < syscall_ns < 100_000, "a system call takes well under 100 microseconds"
# No ratio assertion for Python: interpreter overhead is in both loops and dominates the difference.
