# A tiny backtracking matcher for /^(a+)+b/ that counts its work.
# Each matcher takes a position and a continuation k(end) that tries the rest of the pattern.


def run(text):
    steps = 0  # every time a+ hands a candidate end position to the rest of the pattern
    splits = []  # every sequence of groups that reached the final 'b' test
    current = []

    def a_plus(i, k):
        nonlocal steps
        # a+ is greedy: take the longest run of 'a', then give characters back one at a time.
        longest = i
        while longest < len(text) and text[longest] == 'a':
            longest += 1
        for end in range(longest, i, -1):
            steps += 1
            current.append(text[i:end])
            if k(end):
                return True
            current.pop()
        return False

    def group(i, k):
        # (a+)+ is greedy too: after one group, try another group before trying to continue.
        return a_plus(i, lambda end: group(end, k) or k(end))

    def tail(end):
        splits.append('|'.join(current))
        return text[end:end + 1] == 'b'

    return group(0, tail), steps, splits


# Input "aaac": the pattern cannot match, so the engine tries every sequence of groups that fits in "aaa".
matched, _, splits = run('aaac')
print('group sequences tried for "aaac":')
for s in splits:
    print('  ' + s)
assert matched is False
assert splits == ['aaa', 'aa|a', 'aa', 'a|aa', 'a|a|a', 'a|a', 'a']

# One more 'a' doubles the number of sequences and roughly doubles the steps.
counts = []
for n in range(4, 17, 4):
    _, steps, splits = run('a' * n + 'c')
    counts.append((n, steps, len(splits)))
    print(f'n={n}: {len(splits)} sequences, {steps} steps')
for n, steps, sequences in counts:
    assert sequences == 2 ** n - 1  # every composition of every m <= n
for (_, before, _), (_, after, _) in zip(counts, counts[1:]):
    assert 14 < after / before < 18, 'four more characters should multiply the work by about 16'
print('ok')
