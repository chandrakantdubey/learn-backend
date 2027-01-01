import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { load } from '../../../../tools/load.mjs';
const { analyze, validate, rewrites, PatternError } = await load(import.meta.url);

const summary = (pattern) => analyze(pattern).map((f) => `${f.kind}@${f.position}`);

// ---- analyze: what gets flagged ---------------------------------------

test('safe patterns have no findings', () => {
  for (const p of [
    '', 'abc', '^a+$', '(ab)*', '(ab+)*', '(a|b)*', '(a|b)*c', '(a+)?', '(a+){3}', 'a*b*a*',
    '\\d{3}-\\d{4}', '\\d+\\.\\d+', '(\\d+,)*\\d+', '^[a-z]+@[a-z]+\\.[a-z]{2,}$',
    '(?:\\w+\\s)*\\w*', 'x{2,}y', '\\d*\\D*', '\\w*\\s*', '[a-c]*[d-f]*', '[^a]*a*', 'a{2,3}a{2,3}',
    'a{,3}', 'a{x', '(a|b|c)+', '(a|bc)+',
  ]) {
    assert.deepEqual(summary(p), [], p);
  }
});

test('a quantified group that contains a quantifier and can restart where it ended is a nested quantifier', () => {
  assert.deepEqual(summary('(a+)+'), ['nested-quantifier@4']);
  assert.deepEqual(summary('(a*)*'), ['nested-quantifier@4']);
  assert.deepEqual(summary('(.*)*'), ['nested-quantifier@4']);
  assert.deepEqual(summary('(\\w+\\s?)*'), ['nested-quantifier@8']);
  assert.deepEqual(summary('(a+){2,}'), ['nested-quantifier@4']);
  assert.deepEqual(summary('(?:a+)+'), ['nested-quantifier@6']);
  assert.deepEqual(summary('([a-z]+\\d*)+'), ['nested-quantifier@11']);
  assert.deepEqual(summary('^(\\s*\\w+\\s*)+$'), ['nested-quantifier@12']);
  assert.deepEqual(summary('^(.*,)*$'), ['nested-quantifier@6']);
});

test('every enclosing unbounded repeat is reported, sorted by position', () => {
  assert.deepEqual(summary('((a+)+)+'), ['nested-quantifier@5', 'nested-quantifier@7']);
});

test('the findings carry a reason', () => {
  const [finding] = analyze('(a+)+');
  assert.equal(finding.kind, 'nested-quantifier');
  assert.equal(typeof finding.reason, 'string');
  assert.ok(finding.reason.length > 10);
});

test('an unbounded repeat over alternatives that start alike is an overlapping alternation', () => {
  assert.deepEqual(summary('(a|a)*'), ['overlapping-alternation@5']);
  assert.deepEqual(summary('(a|aa)+'), ['overlapping-alternation@6']);
  assert.deepEqual(summary('(a|b|ab)*'), ['overlapping-alternation@8']);
  assert.deepEqual(summary('(a|[ab])+'), ['overlapping-alternation@8']);
  assert.deepEqual(summary('(?:x|\\w)*'), ['overlapping-alternation@8']);
});

test('an alternation whose branches start differently is safe, and so is a bounded repeat over it', () => {
  assert.deepEqual(summary('(ab|cd)*'), []);
  assert.deepEqual(summary('(a|a){2}'), []);
  assert.deepEqual(summary('(a|a)?'), []);
});

test('two adjacent unbounded repeats that share characters are an adjacent overlap at the second quantifier', () => {
  assert.deepEqual(summary('.*.*'), ['adjacent-overlap@3']);
  assert.deepEqual(summary('a*a*'), ['adjacent-overlap@3']);
  assert.deepEqual(summary('x+x+y'), ['adjacent-overlap@3']);
  assert.deepEqual(summary('\\d+\\d+'), ['adjacent-overlap@5']);
  assert.deepEqual(summary('\\d+\\d+\\d+'), ['adjacent-overlap@5', 'adjacent-overlap@8']);
  assert.deepEqual(summary('a{2,}a{2,}'), ['adjacent-overlap@6']);
  assert.deepEqual(summary('[a-z]*[a-c]+'), ['adjacent-overlap@11']);
  assert.deepEqual(summary('.*n*'), ['adjacent-overlap@3']);
  assert.deepEqual(summary('.*\\.*'), ['adjacent-overlap@4']);
});

test('a repeat that is not directly followed by another unbounded repeat is not adjacent', () => {
  assert.deepEqual(summary('a*'), []);
  assert.deepEqual(summary('.*,.*'), []);
  assert.deepEqual(summary('a*a'), []);
  assert.deepEqual(summary('a?a?'), []);
});

test('several kinds in one pattern are sorted by position then kind', () => {
  assert.deepEqual(summary('(x+x+)+y'), ['adjacent-overlap@4', 'nested-quantifier@6']);
});

test('character classes are compared by the characters they contain', () => {
  assert.deepEqual(summary('[a-c]*[c-e]*'), ['adjacent-overlap@11']);
  assert.deepEqual(summary('[^a]*[^b]*'), ['adjacent-overlap@9']);
  assert.deepEqual(summary('\\w*\\W*'), []);
  assert.deepEqual(summary('\\s*\\S*'), []);
  assert.deepEqual(summary('[a-]*-*'), ['adjacent-overlap@6']);
  assert.deepEqual(summary('[a\\]b]*\\]*'), ['adjacent-overlap@9']);
  assert.deepEqual(summary('[\\d_]*\\w*'), ['adjacent-overlap@8']);
  assert.deepEqual(summary('(\u00e9|\u00e8)*'), []);
  assert.deepEqual(summary('(\u{1F600}+)+'), ['nested-quantifier@4']);
});

test('positions count code points', () => {
  assert.deepEqual(summary('\u{1F600}\u{1F600}(a+)+'), ['nested-quantifier@6']);
});

// ---- analyze: invalid syntax ------------------------------------------

test('invalid patterns throw PatternError with the position of the problem', () => {
  const cases = [
    ['(', 1], ['(a|b', 4], ['a)', 1], ['(a))', 3],
    ['*', 0], ['a|*', 2], ['(*)', 1], ['a**', 2], ['a+?', 2], ['^*', 1], ['a$+', 2], ['{2}', 0], ['a{2}{3}', 4],
    ['ab\\', 2], ['[abc', 0], ['x[a', 1], ['(?=a)', 1], ['(?', 1], ['[z-a]', 1],
    ['\u{1F600}\u{1F600}*+', 3],
  ];
  for (const [pattern, position] of cases) {
    assert.throws(() => analyze(pattern), (e) => {
      assert.ok(e instanceof PatternError, `${pattern}: not a PatternError (${e})`);
      assert.equal(e.position, position, pattern);
      assert.match(e.message, new RegExp(`position ${position}$`));
      return true;
    }, pattern);
  }
});

test('a brace that is not a quantifier is a literal and a lone bracket escape is fine', () => {
  assert.deepEqual(summary('{'), []);
  assert.deepEqual(summary('a{1'), []);
  assert.deepEqual(summary('\\(a+\\)+'), []);
  assert.deepEqual(summary('[(]a+[)]+'), []);
});

test('patterns of a few thousand characters and moderately deep nesting are analyzed quickly', () => {
  const start = performance.now();
  assert.deepEqual(summary('ab*c?'.repeat(800)), []);
  assert.deepEqual(summary('('.repeat(60) + 'a' + ')'.repeat(60)), []);
  assert.equal(analyze('(a+)+'.repeat(300)).filter((f) => f.kind === 'nested-quantifier').length, 300);
  assert.ok(performance.now() - start < 3000);
});

// ---- validate ---------------------------------------------------------

test('validate reports a match and a non-match', () => {
  assert.deepEqual(validate('^[a-z]+$', 'hello'), { ok: true, reason: null });
  assert.deepEqual(validate('^[a-z]+$', 'Hello'), { ok: false, reason: 'no-match' });
  assert.deepEqual(validate('ell', 'hello'), { ok: true, reason: null });
});

test('validate is stable across calls', () => {
  for (let k = 0; k < 3; k++) assert.equal(validate('a', 'a').ok, true);
});

test('input longer than maxLength is rejected as too-long, counting code points', () => {
  assert.deepEqual(validate('^a+$', 'aaaa', { maxLength: 4 }), { ok: true, reason: null });
  assert.deepEqual(validate('^a+$', 'aaaaa', { maxLength: 4 }), { ok: false, reason: 'too-long' });
  assert.equal(validate('^.+$', '\u{1F600}'.repeat(3), { maxLength: 3 }).ok, true);
  assert.equal(validate('^.+$', '\u{1F600}'.repeat(4), { maxLength: 3 }).reason, 'too-long');
});

test('the default maxLength is 1000', () => {
  assert.equal(validate('^a+$', 'a'.repeat(1000)).ok, true);
  assert.equal(validate('^a+$', 'a'.repeat(1001)).reason, 'too-long');
});

test('the length check comes before the pattern check and before matching', () => {
  const adversarial = 'a'.repeat(24) + '!';
  assert.equal(validate('^(a+)+$', adversarial, { maxLength: 10 }).reason, 'too-long');
  assert.equal(validate('(', 'x'.repeat(50), { maxLength: 10 }).reason, 'too-long');
  const huge = 'a'.repeat(2_000_000);
  assert.equal(validate('^a+$', huge, { maxLength: 100 }).reason, 'too-long');
});

test('an unsafe pattern is refused without running it, even on a short input', () => {
  const start = performance.now();
  assert.deepEqual(validate('^(a+)+$', 'a'.repeat(24) + '!'), { ok: false, reason: 'unsafe-pattern' });
  assert.deepEqual(validate('^(a|aa)+$', 'a'.repeat(24) + '!'), { ok: false, reason: 'unsafe-pattern' });
  assert.deepEqual(validate('.*.*x', 'abc'), { ok: false, reason: 'unsafe-pattern' });
  assert.ok(performance.now() - start < 1000);
});

test('an invalid pattern throws PatternError', () => {
  assert.throws(() => validate('(a', 'a'), (e) => e instanceof PatternError && e.position === 2);
});

test('maxLength must be a positive integer', () => {
  for (const bad of [0, -1, 1.5, NaN, '10']) {
    assert.throws(() => validate('a', 'a', { maxLength: bad }), RangeError, String(bad));
  }
});

// ---- rewrites ---------------------------------------------------------

const DANGEROUS = {
  'nested-plus': { pattern: '^(a+)+$', alphabet: 'ab' },
  'alternation': { pattern: '^(a|aa)+$', alphabet: 'ab' },
  'words': { pattern: '^(\\w+\\s?)*$', alphabet: 'a -' },
  'double-x': { pattern: '^(x+x+)+y$', alphabet: 'xy' },
  'padded-words': { pattern: '^(\\s*\\w+\\s*)+$', alphabet: 'a -' },
  'comma-lists': { pattern: '^(.*,)*$', alphabet: 'a,b' },
};

const LONG = {
  'nested-plus': [['a'.repeat(20000) + '!', false], ['a'.repeat(20000), true]],
  'alternation': [['a'.repeat(20000) + '!', false], ['a'.repeat(20000), true]],
  'words': [['ab '.repeat(5000) + '!', false], ['ab '.repeat(5000) + 'x', true]],
  'double-x': [['x'.repeat(20000), false], ['x'.repeat(20000) + 'y', true]],
  'padded-words': [['a '.repeat(10000) + '!', false], ['a '.repeat(10000), true]],
  'comma-lists': [['a,'.repeat(10000) + '\na', false], ['a,'.repeat(10000), true]],
};

function* strings(alphabet, maxLength) {
  let level = [''];
  yield '';
  for (let length = 1; length <= maxLength; length++) {
    const next = [];
    for (const prefix of level) for (const c of alphabet) next.push(prefix + c);
    yield* next;
    level = next;
  }
}

test('rewrites has exactly one pattern per dangerous id', () => {
  const safe = rewrites();
  assert.deepEqual(Object.keys(safe).sort(), Object.keys(DANGEROUS).sort());
});

for (const [id, { pattern, alphabet }] of Object.entries(DANGEROUS)) {
  test(`${id}: ${pattern} is flagged, and its rewrite is clean`, () => {
    const safe = rewrites();
    assert.ok(analyze(pattern).length > 0, 'the checker must flag the dangerous pattern');
    assert.notEqual(safe[id], pattern);
    assert.deepEqual(analyze(safe[id]), [], `the rewrite ${safe[id]} must pass your own checker`);
  });

  test(`${id}: the rewrite accepts and rejects the same short strings`, () => {
    const safe = rewrites();
    const original = new RegExp(pattern);
    const rewrite = new RegExp(safe[id]);
    for (const text of strings(alphabet, 9)) {
      assert.equal(rewrite.test(text), original.test(text), `${JSON.stringify(text)}`);
    }
  });

  test(`${id}: the rewrite is fast on long adversarial input`, () => {
    const safe = rewrites();
    // Runs in a child process so a backtracking rewrite is killed instead of hanging the tests.
    const script = `
      const { pattern, inputs } = JSON.parse(require('fs').readFileSync(0, 'utf8'));
      const re = new RegExp(pattern);
      process.stdout.write(JSON.stringify(inputs.map((s) => re.test(s))));`;
    const inputs = LONG[id].map(([text]) => text);
    const run = spawnSync(process.execPath, ['-e', script], {
      input: JSON.stringify({ pattern: safe[id], inputs }),
      encoding: 'utf8',
      timeout: 8000,
      maxBuffer: 1 << 20,
    });
    assert.ok(!run.error, `the rewrite ${safe[id]} did not finish on a 20000 character input (${run.error?.code})`);
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), LONG[id].map(([, expected]) => expected));
  });
}
