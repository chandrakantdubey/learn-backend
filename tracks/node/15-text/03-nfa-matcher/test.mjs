import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { compile, PatternError } = await load(import.meta.url);

const matches = (pattern, text) => compile(pattern).test(text);

test('literals match anywhere in the text', () => {
  assert.equal(matches('abc', 'abc'), true);
  assert.equal(matches('abc', 'xxabcxx'), true);
  assert.equal(matches('abc', 'ab'), false);
  assert.equal(matches('abc', 'acb'), false);
});

test('the empty pattern matches every text', () => {
  assert.equal(matches('', ''), true);
  assert.equal(matches('', 'abc'), true);
});

test('dot matches one character except newline', () => {
  assert.equal(matches('a.c', 'abc'), true);
  assert.equal(matches('a.c', 'ac'), false);
  assert.equal(matches('a.c', 'a\nc'), false);
  assert.equal(matches('^.$', '\u{1F600}'), true, 'a code point outside the BMP is one character');
  assert.equal(matches('^..$', '\u{1F600}'), false);
});

test('star, plus and question mark', () => {
  assert.equal(matches('^ab*c$', 'ac'), true);
  assert.equal(matches('^ab*c$', 'abbbc'), true);
  assert.equal(matches('^ab+c$', 'ac'), false);
  assert.equal(matches('^ab+c$', 'abc'), true);
  assert.equal(matches('^ab?c$', 'abc'), true);
  assert.equal(matches('^ab?c$', 'abbc'), false);
});

test('alternation has the lowest precedence and groups override it', () => {
  assert.equal(matches('^ab|cd$', 'abzz'), true);
  assert.equal(matches('^ab|cd$', 'zzcd'), true);
  assert.equal(matches('^ab|cd$', 'abcd'), true);
  assert.equal(matches('^(ab|cd)$', 'abcd'), false);
  assert.equal(matches('^(ab|cd)$', 'cd'), true);
  assert.equal(matches('^(a|b|c)+$', 'abcabc'), true);
  assert.equal(matches('^(a|b|c)+$', 'abxabc'), false);
});

test('empty branches and empty groups are allowed', () => {
  assert.equal(matches('^a|$', ''), true);
  assert.equal(matches('^(|a)b$', 'b'), true);
  assert.equal(matches('^(|a)b$', 'ab'), true);
  assert.equal(matches('^()a$', 'a'), true);
  assert.equal(matches('^a(b|)$', 'a'), true);
});

test('anchors only match at the ends of the whole text', () => {
  assert.equal(matches('^abc', 'abcd'), true);
  assert.equal(matches('^abc', 'xabc'), false);
  assert.equal(matches('abc$', 'xabc'), true);
  assert.equal(matches('abc$', 'abcx'), false);
  assert.equal(matches('^$', ''), true);
  assert.equal(matches('^$', 'a'), false);
  assert.equal(matches('^$', '\n'), false, 'no multiline mode');
  assert.equal(matches('a^b', 'ab'), false);
  assert.equal(matches('a$b', 'ab'), false);
  assert.equal(matches('(^a|b)c', 'xbc'), true);
  assert.equal(matches('(^a|b)c', 'xac'), false);
});

test('a backslash makes the next character literal', () => {
  assert.equal(matches('^a\\.b$', 'a.b'), true);
  assert.equal(matches('^a\\.b$', 'axb'), false);
  assert.equal(matches('^\\*+$', '***'), true);
  assert.equal(matches('^\\(a\\)$', '(a)'), true);
  assert.equal(matches('^a\\|b$', 'a|b'), true);
  assert.equal(matches('^a\\|b$', 'a'), false);
  assert.equal(matches('^\\\\$', '\\'), true);
  assert.equal(matches('\\^a', 'x^a'), true);
  assert.equal(matches('a\\$', 'a$'), true);
  assert.equal(matches('^\\n$', 'n'), true, 'an escaped letter is just that letter');
});

test('a group can be repeated and nested', () => {
  assert.equal(matches('^(ab)+$', 'ababab'), true);
  assert.equal(matches('^(ab)+$', 'ababa'), false);
  assert.equal(matches('^((a|b)c)*$', 'acbcac'), true);
  assert.equal(matches('^(a*)*$', 'aaaa'), true);
  assert.equal(matches('^(a*)+$', ''), true);
  assert.equal(matches('^(a?)*b$', 'aab'), true);
  assert.equal(matches('^((a))$', 'a'), true);
});

test('the same compiled matcher can be used repeatedly', () => {
  const re = compile('^a+b$');
  assert.equal(re.test('aab'), true);
  assert.equal(re.test('b'), false);
  assert.equal(re.test('aab'), true);
  assert.equal(re.test('aabb'), false);
});

test('syntax errors throw PatternError with the position of the offending character', () => {
  const cases = [
    ['*', 0],
    ['?', 0],
    ['+a', 0],
    ['a|*', 2],
    ['a|?b', 2],
    ['(*)', 1],
    ['a**', 2],
    ['a+?', 2],
    ['^*', 1],
    ['$+', 1],
    ['(a', 2],
    ['((', 2],
    ['(a|b', 4],
    ['a)', 1],
    ['(a))', 3],
    [')', 0],
    ['\\', 0],
    ['ab\\', 2],
  ];
  for (const [pattern, position] of cases) {
    assert.throws(
      () => compile(pattern),
      (err) => err instanceof PatternError && err.position === position,
      `${JSON.stringify(pattern)} should fail at ${position}`,
    );
  }
});

test('positions count characters, not UTF-16 units', () => {
  assert.throws(
    () => compile('\u{1F600}\u{1F600}*+'),
    (err) => err instanceof PatternError && err.position === 3,
  );
});

test('PatternError is an Error with a readable message', () => {
  try {
    compile('a)');
    assert.fail('expected an error');
  } catch (err) {
    assert.ok(err instanceof Error);
    assert.equal(err.name, 'PatternError');
    assert.match(err.message, /1/);
  }
});

// --- comparison with the built-in engine -------------------------------------

const PATTERNS = [
  'a', 'ab', 'a*', 'a+', 'a?', 'a*b', 'a+b', 'a?b', '^a*$', '^a+$', '^a?$',
  'a|b', 'ab|cd', '^(a|b)*$', '^(a|b)+c$', '(ab)*', '(ab)+', '^(ab)*$', '^(ab|a)(bc|c)?$',
  '.', '^.$', '^..$', '.*', '^.*$', '^.+$', 'a.b', 'a.*b', '^a.*b$', '.*a.*b.*',
  '(a*)*', '(a*)*b', '^(a*)*b$', '^(a*)+$', '(a|b*)*c', '^(a?)*a$', '^(a|aa)+$', '^(a+)+$',
  '(|a)b', '^(|a|b)+$', '()', '^()$', 'a(b|)c',
  '^', '$', '^$', '^^a', 'a$$', 'a^b', '(^a)b', 'a(b$)',
  '\\.', '\\*', 'a\\+b', '\\(a\\)', '\\|', '\\\\', '\\^', '\\$', '^\\.*$',
  'x(a|b)*y', '(a|b)(c|d)(e|f)', '((a|b)(c|d))+', '(a(b(c)?)?)+',
  'ab*c?d+e', '(abc|abd)+x?', 'a*a*a*b', '(a|b)*abb',
];

const INPUTS = [
  '', 'a', 'b', 'c', 'ab', 'ba', 'abc', 'abd', 'aab', 'abb', 'aaa', 'aaab', 'abab', 'ababab',
  'abcabc', 'cd', 'abcd', 'abbc', 'xaby', 'xaabby', 'xy', 'a.b', '.', '***', '(a)', 'a|b', '\\',
  '^', '$', 'a+b', 'aabbaabb', 'acbdce', 'abcabd', 'abcabdx', 'bbbabb', 'aXb', ' ', 'ab ab',
  'é', 'aéb', '\u{1F600}', 'a\u{1F600}b',
];

test('agrees with the built-in engine on a table of patterns and inputs', () => {
  let checked = 0;
  for (const p of PATTERNS) {
    const builtin = new RegExp(p, 'su');
    const re = compile(p);
    for (const s of INPUTS) {
      assert.equal(re.test(s), builtin.test(s), `pattern ${JSON.stringify(p)} on ${JSON.stringify(s)}`);
      checked++;
    }
  }
  assert.ok(checked > 2000);
});

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('agrees with the built-in engine on random patterns', () => {
  const rand = mulberry32(12345);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const quant = () => pick(['*', '+', '?']);
  const literal = () => pick(['a', 'b', 'c', '.']);
  function gen(depth) {
    if (depth === 0) return literal();
    switch (Math.floor(rand() * 5)) {
      case 0: return gen(depth - 1) + gen(depth - 1);
      case 1: return `(${gen(depth - 1)}|${gen(depth - 1)})`;
      case 2: return `(${gen(depth - 1)})${quant()}`;
      case 3: return literal() + quant();
      default: return literal();
    }
  }
  const alphabet = ['a', 'b', 'c'];
  for (let n = 0; n < 300; n++) {
    let p = gen(3);
    if (rand() < 0.3) p = `^${p}`;
    if (rand() < 0.3) p = `${p}$`;
    const builtin = new RegExp(p, 'su');
    const re = compile(p);
    for (let k = 0; k < 20; k++) {
      let s = '';
      for (let len = Math.floor(rand() * 9); len > 0; len--) s += pick(alphabet);
      assert.equal(re.test(s), builtin.test(s), `pattern ${JSON.stringify(p)} on ${JSON.stringify(s)}`);
    }
  }
});

// --- linear time ---------------------------------------------------------------

function timed(fn) {
  const start = performance.now();
  const result = fn();
  return { result, ms: performance.now() - start };
}

test('(a*)*b on 5000 a characters finishes fast', () => {
  const re = compile('(a*)*b');
  const { result, ms } = timed(() => re.test('a'.repeat(5000)));
  assert.equal(result, false);
  assert.ok(ms < 2000, `took ${ms.toFixed(0)} ms`);
  assert.equal(re.test('a'.repeat(5000) + 'b'), true);
});

test('other patterns that make backtracking engines explode stay fast', () => {
  const cases = [
    ['^(a+)+$', 'a'.repeat(5000) + '!', false],
    ['^(a|aa)+$', 'a'.repeat(5000) + 'b', false],
    ['^(a|a)*$', 'a'.repeat(5000) + 'b', false],
    ['(x+x+)+y', 'x'.repeat(5000), false],
    ['^(a?)*a$', 'a'.repeat(5000), true],
  ];
  const { ms } = timed(() => {
    for (const [pattern, text, want] of cases) {
      assert.equal(compile(pattern).test(text), want, pattern);
    }
  });
  assert.ok(ms < 5000, `took ${ms.toFixed(0)} ms`);
});
