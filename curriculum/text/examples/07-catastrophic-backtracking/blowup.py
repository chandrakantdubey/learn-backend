# Time dangerous patterns on growing input with Python's backtracking engine (re).
import re
import time


def best_of(runs, fn):
    best = float('inf')
    for _ in range(runs):
        t = time.perf_counter()
        fn()
        best = min(best, (time.perf_counter() - t) * 1000)
    return best


# Exponential: n characters that almost match, then one that makes the match fail.
exponential = [
    ('^(a+)+$', re.compile(r'^(a+)+$'), lambda n: 'a' * n + 'b'),
    ('^(a|a)*$', re.compile(r'^(a|a)*$'), lambda n: 'a' * n + 'b'),
    ('^(.*)*x', re.compile(r'^(.*)*x'), lambda n: 'a' * n),
]
sizes = [14, 18, 21]
for name, rx, make in exponential:
    ms = []
    for n in sizes:
        text = make(n)
        ms.append(best_of(1, lambda: rx.search(text)))
        assert rx.search(text) is None  # the match fails, slowly
    print(f'{name:<10} ' + '  '.join(f'n={n}: {t:.1f} ms' for n, t in zip(sizes, ms)))
    # 3 more characters should cost about 2^3 = 8 times more. Require only 3x so slow and fast machines pass.
    assert ms[2] / max(ms[1], 0.01) > 3, f'{name} did not grow exponentially: {ms}'

# Polynomial: k adjacent quantifiers over the same characters can split the input in about n^k ways.
# Growing the input 4x should cost about 4^k times more (16x for k=2, 64x for k=3). Linear would be 4x.
polynomial = [
    (r'\s+$', re.compile(r'\s+$'), lambda n: ' ' * n + 'x', 1000, 6),  # unanchored: every start position is a fresh attempt
    (r'^\s*\s*x', re.compile(r'^\s*\s*x'), lambda n: ' ' * n, 1000, 6),
    (r'^\s*\s*\s*x', re.compile(r'^\s*\s*\s*x'), lambda n: ' ' * n, 100, 24),
]
for name, rx, make, n, min_ratio in polynomial:
    small = best_of(3, lambda: rx.search(make(n)))
    large = best_of(3, lambda: rx.search(make(4 * n)))
    print(f'{name:<13} n={n}: {small:.1f} ms  n={4 * n}: {large:.1f} ms')
    assert large / max(small, 0.01) > min_ratio, f'{name}: expected super-linear growth'
print('ok')
