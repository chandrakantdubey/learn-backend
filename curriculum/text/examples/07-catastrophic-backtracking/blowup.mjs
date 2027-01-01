// Time dangerous patterns on growing input with V8's backtracking engine (Irregexp).
import assert from 'node:assert/strict';

const bestOf = (runs, fn) => {
  let best = Infinity;
  for (let i = 0; i < runs; i++) {
    const t = performance.now();
    fn();
    best = Math.min(best, performance.now() - t);
  }
  return best;
};

// Exponential: n characters that almost match, then one that makes the match fail.
const exponential = [
  ['^(a+)+$', /^(a+)+$/, (n) => 'a'.repeat(n) + 'b'],
  ['^(a|a)*$', /^(a|a)*$/, (n) => 'a'.repeat(n) + 'b'],
  ['^(.*)*x', /^(.*)*x/, (n) => 'a'.repeat(n)],
];
const sizes = [14, 18, 21];
for (const [name, re, make] of exponential) {
  const ms = sizes.map((n) => bestOf(1, () => assert.equal(re.test(make(n)), false)));
  console.log(`${name.padEnd(10)} ` + sizes.map((n, i) => `n=${n}: ${ms[i].toFixed(1)} ms`).join('  '));
  // 3 more characters should cost about 2^3 = 8 times more. Require only 3x so slow and fast machines pass.
  assert.ok(ms[2] / Math.max(ms[1], 0.01) > 3, `${name} did not grow exponentially: ${ms}`);
}

// Polynomial: k adjacent quantifiers over the same characters can split the input in about n^k ways.
// Growing the input 4x should cost about 4^k times more (16x for k=2, 64x for k=3). Linear would be 4x.
const polynomial = [
  ['\\s+$', /\s+$/, (n) => ' '.repeat(n) + 'x', 1000, 2, 6], // unanchored: every start position is a fresh attempt
  ['^\\s*\\s*x', /^\s*\s*x/, (n) => ' '.repeat(n), 1000, 2, 6],
  ['^\\s*\\s*\\s*x', /^\s*\s*\s*x/, (n) => ' '.repeat(n), 100, 3, 24],
];
for (const [name, re, make, n, , minRatio] of polynomial) {
  const small = bestOf(3, () => re.test(make(n)));
  const large = bestOf(3, () => re.test(make(4 * n)));
  console.log(`${name.padEnd(13)} n=${n}: ${small.toFixed(1)} ms  n=${4 * n}: ${large.toFixed(1)} ms`);
  assert.ok(large / Math.max(small, 0.01) > minRatio, `${name}: expected super-linear growth`);
}
console.log('ok');
