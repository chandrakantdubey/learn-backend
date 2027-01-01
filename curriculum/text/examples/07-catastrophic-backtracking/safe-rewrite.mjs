// Rewrite dangerous patterns so they accept the same strings, and check that the rewrites stay fast.
import assert from 'node:assert/strict';

// Best of `runs` runs, in milliseconds, so one garbage collection pause does not decide an assertion.
const time = (fn, runs = 1) => {
  let best = Infinity;
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    fn();
    best = Math.min(best, performance.now() - t);
  }
  return best;
};

// Each pair is [dangerous, safe]. The safe pattern has exactly one way to match any string.
const pairs = [
  // (a+)+ can split a run of a's in 2^(n-1) ways. a+ has one.
  { bad: /^(a+)+$/, good: /^a+$/, hostile: (n) => 'a'.repeat(n) + 'b', strings: ['', 'a', 'aaa', 'ab', 'ba', 'aab', 'b'] },
  // Words with an optional single space: the space can be absent, so \w+ can split a word anywhere.
  // Rewrite: a word, then any number of (required separator, word), then an optional trailing space.
  {
    bad: /^(\w+\s?)*$/,
    good: /^(?:\w+(?:\s\w+)*\s?)?$/,
    hostile: (n) => 'a'.repeat(n) + '!',
    strings: ['', 'a', 'ab cd', 'ab cd ', 'ab  cd', ' ab', 'ab!', 'a b c d e', 'a_b 9', ' '],
  },
];

for (const { bad, good, hostile, strings } of pairs) {
  for (const s of strings) assert.equal(good.test(s), bad.test(s), `${good} and ${bad} disagree on ${JSON.stringify(s)}`);
  const slow = time(() => bad.test(hostile(21)));
  const fast = time(() => good.test(hostile(500_000)), 3);
  console.log(`${String(good).padEnd(24)} n=500000: ${fast.toFixed(1)} ms   (${String(bad)} at n=21: ${slow.toFixed(1)} ms)`);
  // The safe pattern handles an input 25,000 times longer in less time than the dangerous one needs at n=21.
  assert.ok(fast < slow, 'the rewrite should be faster on hostile input');
}

// Trailing whitespace: /\s+$/ restarts at every space of a long run. Starting only where a run begins is linear.
const oldTrim = /\s+$/;
const newTrim = /(?<!\s)\s+$/;
for (const s of ['', ' ', 'a', 'a ', 'a  b', 'a  b  ', '  x', ' \t\n']) assert.equal(newTrim.test(s), oldTrim.test(s));
const spaces = ' '.repeat(200_000) + 'x';
const oldMs = time(() => oldTrim.test(' '.repeat(4000) + 'x'));
const newMs = time(() => newTrim.test(spaces), 3);
console.log(`(?<!\\s)\\s+$ n=200000: ${newMs.toFixed(1)} ms   (\\s+$ at n=4000: ${oldMs.toFixed(1)} ms)`);
assert.ok(newMs < oldMs, 'the rewrite should beat the old pattern on a 50x longer input');

// JavaScript has no atomic groups and no possessive quantifiers.
assert.throws(() => new RegExp('(?>a+)b'), SyntaxError);
assert.throws(() => new RegExp('a++b'), SyntaxError);
// A lookahead is atomic, and a backreference then consumes what it captured: (?=(a+))\1 behaves like (?>a+).
const atomic = /^(?:(?=(a+))\1)+$/;
assert.equal(atomic.test('aaa'), true);
const atomicMs = time(() => assert.equal(atomic.test('a'.repeat(500_000) + 'b'), false), 3);
console.log(`^(?:(?=(a+))\\1)+$ n=500000: ${atomicMs.toFixed(1)} ms`);
assert.ok(atomicMs < oldMs, 'the atomic emulation should be linear');
console.log('ok');
