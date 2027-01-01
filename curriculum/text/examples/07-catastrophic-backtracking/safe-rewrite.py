# Rewrite dangerous patterns so they accept the same strings, and check that the rewrites stay fast.
import re
import time


def best_of(fn, runs=1):
    """Best of `runs` runs, in milliseconds, so one slow run does not decide an assertion."""
    best = float('inf')
    for _ in range(runs):
        t = time.perf_counter()
        fn()
        best = min(best, (time.perf_counter() - t) * 1000)
    return best


# Each pair is (dangerous, safe). The safe pattern has exactly one way to match any string.
pairs = [
    # (a+)+ can split a run of a's in 2^(n-1) ways. a+ has one.
    (r'^(a+)+$', r'^a+$', lambda n: 'a' * n + 'b', ['', 'a', 'aaa', 'ab', 'ba', 'aab', 'b']),
    # Words with an optional single space: the space can be absent, so \w+ can split a word anywhere.
    # Rewrite: a word, then any number of (required separator, word), then an optional trailing space.
    (r'^(\w+\s?)*$', r'^(?:\w+(?:\s\w+)*\s?)?$', lambda n: 'a' * n + '!',
     ['', 'a', 'ab cd', 'ab cd ', 'ab  cd', ' ab', 'ab!', 'a b c d e', 'a_b 9', ' ']),
]
for bad, good, hostile, strings in pairs:
    rb, rg = re.compile(bad), re.compile(good)
    for s in strings:
        assert bool(rg.search(s)) == bool(rb.search(s)), f'{good} and {bad} disagree on {s!r}'
    slow = best_of(lambda: rb.search(hostile(21)))
    fast = best_of(lambda: rg.search(hostile(500_000)), 3)
    print(f'{good:<24} n=500000: {fast:.1f} ms   ({bad} at n=21: {slow:.1f} ms)')
    # The safe pattern handles an input 25,000 times longer in less time than the dangerous one needs at n=21.
    assert fast < slow, 'the rewrite should be faster on hostile input'

# Trailing whitespace: \s+$ restarts at every space of a long run. Starting only where a run begins is linear.
old_trim, new_trim = re.compile(r'\s+$'), re.compile(r'(?<!\s)\s+$')
for s in ['', ' ', 'a', 'a ', 'a  b', 'a  b  ', '  x', ' \t\n']:
    assert bool(new_trim.search(s)) == bool(old_trim.search(s))
old_ms = best_of(lambda: old_trim.search(' ' * 4000 + 'x'))
new_ms = best_of(lambda: new_trim.search(' ' * 200_000 + 'x'), 3)
print(f'(?<!\\s)\\s+$ n=200000: {new_ms:.1f} ms   (\\s+$ at n=4000: {old_ms:.1f} ms)')
assert new_ms < old_ms, 'the rewrite should beat the old pattern on a 50x longer input'

# Python 3.11 added atomic groups (?>...) and possessive quantifiers a++ to re.
atomic, possessive = re.compile(r'^(?>a+)+$'), re.compile(r'^(?:a++)+$')
for rx in (atomic, possessive):
    assert rx.search('aaa') and not rx.search('aab')
    ms = best_of(lambda: rx.search('a' * 500_000 + 'b'), 3)
    print(f'{rx.pattern:<12} n=500000: {ms:.1f} ms')
    assert ms < old_ms, 'atomic and possessive forms should be linear'

# Atomic matching changes what matches: once a+ has taken every 'a', it never gives one back.
assert re.search(r'a+ab', 'aaab')
assert not re.search(r'(?>a+)ab', 'aaab')
assert not re.search(r'a++ab', 'aaab')
print('ok')
