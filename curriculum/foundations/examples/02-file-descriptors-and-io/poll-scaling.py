# Cost of one wait call as the number of watched descriptors grows, with exactly one descriptor ready.
# select() and poll() pass the whole list to the kernel on every call, so their cost grows with the list.
# epoll keeps the list inside the kernel and returns only the ready descriptors.
# (Python only: Node.js and Go do not expose these three calls in their standard libraries.)
import os
import resource
import select
import time

soft, hard = resource.getrlimit(resource.RLIMIT_NOFILE)
resource.setrlimit(resource.RLIMIT_NOFILE, (min(hard, 100_000), hard))

ROUNDS = 300
FD_SETSIZE = 1024  # fixed size of the bit set behind select(), glibc on Linux
results = {}


def measure(fn):
    t0 = time.perf_counter()
    for _ in range(ROUNDS):
        fn()
    return (time.perf_counter() - t0) / ROUNDS * 1e6  # microseconds per call


for n in (10, 100, 400, 1000, 10_000):
    pipes = [os.pipe() for _ in range(n)]  # (read end, write end): nothing to read until we write
    readers = [r for r, _ in pipes]
    os.write(pipes[-1][1], b"x")  # exactly one ready descriptor (level-triggered: stays ready)

    if max(readers) < FD_SETSIZE:  # select() cannot watch a descriptor number >= 1024
        results[("select", n)] = measure(lambda: select.select(readers, [], [], 0))

    p = select.poll()
    for r in readers:
        p.register(r, select.POLLIN)
    results[("poll", n)] = measure(lambda: p.poll(0))

    ep = select.epoll()
    for r in readers:
        ep.register(r, select.EPOLLIN)
    results[("epoll", n)] = measure(lambda: ep.poll(0))

    ep.close()
    for r, w in pipes:
        os.close(r)
        os.close(w)

print(f"{'watched':>8} {'select':>10} {'poll':>10} {'epoll':>10}   (microseconds per call, 1 ready)")
for n in (10, 100, 400, 1000, 10_000):
    cells = [f"{results[(k, n)]:>10.1f}" if (k, n) in results else f"{'n/a':>10}" for k in ("select", "poll", "epoll")]
    print(f"{n:>8} " + " ".join(cells))

# epoll barely notices the list size, poll and select grow with it.
assert results[("poll", 10_000)] > 20 * results[("poll", 10)]
assert results[("epoll", 10_000)] < 5 * results[("epoll", 10)] + 5
assert results[("epoll", 10_000)] * 10 < results[("poll", 10_000)]
