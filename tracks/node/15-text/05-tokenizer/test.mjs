import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { tokenize, parse, evaluate, FilterError } = await load(import.meta.url);

const summary = (src) => tokenize(src).map((t) => [t.type, t.value]);

test('tokens carry type, value, offset, line and column', () => {
  assert.deepEqual(tokenize('status = "open"'), [
    { type: 'ident', value: 'status', offset: 0, line: 1, column: 1 },
    { type: 'op', value: '=', offset: 7, line: 1, column: 8 },
    { type: 'string', value: 'open', offset: 9, line: 1, column: 10 },
    { type: 'eof', value: null, offset: 15, line: 1, column: 16 },
  ]);
});

test('every kind of token', () => {
  assert.deepEqual(summary('a.b != 1.5 and not x in [true, null, -3] or (y <= 2)'), [
    ['ident', 'a.b'], ['op', '!='], ['number', 1.5], ['keyword', 'and'], ['keyword', 'not'],
    ['ident', 'x'], ['keyword', 'in'], ['punct', '['], ['keyword', 'true'], ['punct', ','],
    ['keyword', 'null'], ['punct', ','], ['number', -3], ['punct', ']'], ['keyword', 'or'],
    ['punct', '('], ['ident', 'y'], ['op', '<='], ['number', 2], ['punct', ')'], ['eof', null],
  ]);
  assert.deepEqual(summary('< <= > >= = !='), [
    ['op', '<'], ['op', '<='], ['op', '>'], ['op', '>='], ['op', '='], ['op', '!='], ['eof', null],
  ]);
});

test('empty and whitespace-only input give just the end token', () => {
  assert.deepEqual(tokenize(''), [{ type: 'eof', value: null, offset: 0, line: 1, column: 1 }]);
  const [eof] = tokenize('  \n ');
  assert.deepEqual(eof, { type: 'eof', value: null, offset: 4, line: 2, column: 2 });
});

test('line and column restart after a newline', () => {
  const tokens = tokenize('a = 1\n  and b = 2');
  const and = tokens.find((t) => t.value === 'and');
  assert.deepEqual([and.offset, and.line, and.column], [8, 2, 3]);
  const two = tokens.at(-2);
  assert.deepEqual([two.value, two.offset, two.line, two.column], [2, 16, 2, 11]);
});

test('offsets and columns count code points, not UTF-16 units', () => {
  const tokens = tokenize('name = "\u{1F600}" and x');
  assert.equal(tokens[2].value, '\u{1F600}');
  assert.deepEqual([tokens[3].value, tokens[3].offset, tokens[3].column], ['and', 11, 12]);
});

test('string escapes', () => {
  assert.equal(tokenize('"a\\"b\\\\c\\n\\t\\r\\b\\f\\/"')[0].value, 'a"b\\c\n\t\r\b\f/');
  assert.equal(tokenize('"\\u0041\\u00e9"')[0].value, 'A\u00e9');
  assert.equal(tokenize('"\\ud83d\\ude00"')[0].value, '\u{1F600}', 'a surrogate pair is one code point');
  assert.equal(tokenize('""')[0].value, '');
  assert.equal(tokenize('"tab\there"')[0].value, 'tab\there');
});

test('numbers', () => {
  assert.deepEqual(summary('0 7 -12 3.25 0.5 -0.5'), [
    ['number', 0], ['number', 7], ['number', -12], ['number', 3.25], ['number', 0.5], ['number', -0.5],
    ['eof', null],
  ]);
});

test('keywords are whole words; longer identifiers stay identifiers', () => {
  assert.deepEqual(summary('android order in_stock nullable truely a.b.c _x1 true.x'), [
    ['ident', 'android'], ['ident', 'order'], ['ident', 'in_stock'], ['ident', 'nullable'],
    ['ident', 'truely'], ['ident', 'a.b.c'], ['ident', '_x1'], ['ident', 'true.x'], ['eof', null],
  ]);
  assert.deepEqual(summary('AND'), [['ident', 'AND'], ['eof', null]], 'keywords are lower case only');
});

const tokenErrors = [
  ['a = #', "unexpected character '#'", 1, 5],
  ['a = "abc', 'unterminated string', 1, 5],
  ['a = "ab\nc"', 'unterminated string', 1, 5],
  ['a = "abc\\', 'unterminated string', 1, 5],
  ['a = "x\\q"', 'invalid escape \\q', 1, 7],
  ['a = "\\u12G4"', 'invalid \\u escape', 1, 6],
  ['a = "\\u12"', 'invalid \\u escape', 1, 6],
  ['"\\ud83d"', 'invalid \\u escape', 1, 2],
  ['"\\ude00"', 'invalid \\u escape', 1, 2],
  ['a = 01', 'invalid number', 1, 5],
  ['a = 1.', 'invalid number', 1, 5],
  ['a = 1.2.3', 'invalid number', 1, 5],
  ['a = 12abc', 'invalid number', 1, 5],
  ['a = -', "unexpected character '-'", 1, 5],
  ['a = - 1', "unexpected character '-'", 1, 5],
  ['a! 1', "unexpected character '!'", 1, 2],
  ['a..b = 1', 'invalid identifier', 1, 1],
  ['x and a. = 1', 'invalid identifier', 1, 7],
  ['a.1 = 1', 'invalid identifier', 1, 1],
  ['caf\u00e9 = 1', "unexpected character '\u00e9'", 1, 4],
  ['a = 1\n and b = @', "unexpected character '@'", 2, 10],
  ['\u{1F600} = 1', "unexpected character '\u{1F600}'", 1, 1],
];

for (const [src, fragment, line, column] of tokenErrors) {
  test(`tokenize rejects ${JSON.stringify(src)}`, () => {
    assert.throws(
      () => tokenize(src),
      (err) => {
        assert.ok(err instanceof FilterError, 'must throw FilterError');
        assert.ok(err.message.includes(fragment), `message "${err.message}" should mention "${fragment}"`);
        assert.equal(err.line, line);
        assert.equal(err.column, column);
        assert.ok(err.message.endsWith(`at line ${line} column ${column}`), err.message);
        return true;
      },
    );
  });
}

test('FilterError carries the offset', () => {
  try {
    tokenize('a = 1\n and b = @');
    assert.fail('should throw');
  } catch (err) {
    assert.equal(err.offset, 15);
    assert.equal(err.message, "unexpected character '@' at line 2 column 10");
  }
});

// ---- parser ----

const cmp = (field, op, value) => ({ type: 'cmp', field, op, value });
const and = (left, right) => ({ type: 'and', left, right });
const or = (left, right) => ({ type: 'or', left, right });
const not = (operand) => ({ type: 'not', operand });

test('comparison and in nodes', () => {
  assert.deepEqual(parse('status = "open"'), cmp('status', '=', 'open'));
  assert.deepEqual(parse('n >= -2.5'), cmp('n', '>=', -2.5));
  assert.deepEqual(parse('a.b != null'), cmp('a.b', '!=', null));
  assert.deepEqual(parse('ok = true'), cmp('ok', '=', true));
  assert.deepEqual(parse('tag in ["a", "b"]'), { type: 'in', field: 'tag', values: ['a', 'b'] });
  assert.deepEqual(parse('tag in []'), { type: 'in', field: 'tag', values: [] });
  assert.deepEqual(parse('x in [1, null, false]'), { type: 'in', field: 'x', values: [1, null, false] });
});

test('and binds tighter than or', () => {
  assert.deepEqual(
    parse('a = 1 or b = 2 and c = 3'),
    or(cmp('a', '=', 1), and(cmp('b', '=', 2), cmp('c', '=', 3))),
  );
  assert.deepEqual(
    parse('a = 1 and b = 2 or c = 3'),
    or(and(cmp('a', '=', 1), cmp('b', '=', 2)), cmp('c', '=', 3)),
  );
});

test('and and or are left associative', () => {
  assert.deepEqual(
    parse('a = 1 or b = 2 or c = 3'),
    or(or(cmp('a', '=', 1), cmp('b', '=', 2)), cmp('c', '=', 3)),
  );
  assert.deepEqual(
    parse('a = 1 and b = 2 and c = 3'),
    and(and(cmp('a', '=', 1), cmp('b', '=', 2)), cmp('c', '=', 3)),
  );
});

test('not binds tighter than and', () => {
  assert.deepEqual(parse('not a = 1 and b = 2'), and(not(cmp('a', '=', 1)), cmp('b', '=', 2)));
  assert.deepEqual(parse('not not a = 1'), not(not(cmp('a', '=', 1))));
  assert.deepEqual(parse('not (a = 1 or b = 2)'), not(or(cmp('a', '=', 1), cmp('b', '=', 2))));
});

test('parentheses override precedence and leave no node behind', () => {
  assert.deepEqual(
    parse('(a = 1 or b = 2) and c = 3'),
    and(or(cmp('a', '=', 1), cmp('b', '=', 2)), cmp('c', '=', 3)),
  );
  assert.deepEqual(parse('((a = 1))'), cmp('a', '=', 1));
});

test('the documented example', () => {
  assert.deepEqual(
    parse('status = "open" and (priority > 2 or tag in ["a","b"])'),
    and(cmp('status', '=', 'open'), or(cmp('priority', '>', 2), { type: 'in', field: 'tag', values: ['a', 'b'] })),
  );
});

test('whitespace, including newlines, is free', () => {
  assert.deepEqual(parse('\n a\t=\r\n1\n'), cmp('a', '=', 1));
  assert.deepEqual(parse('a=1 and(b=2)'), and(cmp('a', '=', 1), cmp('b', '=', 2)));
});

const parseErrors = [
  ['', 'end of input', 1, 1],
  ['   ', 'end of input', 1, 4],
  ['status =', 'end of input', 1, 9],
  ['(a = 1', 'end of input', 1, 7],
  ['a = 1 b = 2', 'expected', 1, 7],
  ['a = b', 'expected', 1, 5],
  ['a in 1', 'expected', 1, 6],
  ['a in [1,]', 'expected', 1, 9],
  ['a in [1 2]', 'expected', 1, 9],
  ['a in ["x"', 'end of input', 1, 10],
  ['a = 1)', 'expected', 1, 6],
  ['and a = 1', 'expected', 1, 1],
  ['()', 'expected', 1, 2],
  ['a 1', 'expected', 1, 3],
  ['a', 'end of input', 1, 2],
  ['a = 1 and', 'end of input', 1, 10],
  ['a = 1 and or b = 2', 'expected', 1, 11],
  ['a = = 1', 'expected', 1, 5],
  ['a == 1', 'expected', 1, 4],
  ['not', 'end of input', 1, 4],
  ['a = 1 and\n  b =', 'end of input', 2, 6],
  ['a = 1\n\n  b = 2', 'expected', 3, 3],
  ['a = #', "unexpected character '#'", 1, 5],
];

for (const [src, fragment, line, column] of parseErrors) {
  test(`parse rejects ${JSON.stringify(src)}`, () => {
    assert.throws(
      () => parse(src),
      (err) => {
        assert.ok(err instanceof FilterError, 'must throw FilterError');
        assert.ok(err.message.includes(fragment), `message "${err.message}" should mention "${fragment}"`);
        assert.equal(err.line, line);
        assert.equal(err.column, column);
        assert.ok(err.message.endsWith(`at line ${line} column ${column}`), err.message);
        return true;
      },
    );
  });
}

test('a found token is named in the message', () => {
  assert.throws(() => parse('a = 1 b = 2'), /expected .*found identifier b at line 1 column 7/);
  assert.throws(() => parse('a = 1)'), /found '\)'/);
  assert.throws(() => parse('a = b'), /found identifier b/);
});

test('nesting up to 100 levels parses, level 101 is refused', () => {
  const nest = (n) => '('.repeat(n) + 'a = 1' + ')'.repeat(n);
  assert.deepEqual(parse(nest(100)), cmp('a', '=', 1));
  assert.throws(
    () => parse(nest(101)),
    (err) => err instanceof FilterError && /nesting too deep/.test(err.message) && err.column === 101,
  );
  assert.deepEqual(parse('not '.repeat(100) + 'a = 1').type, 'not');
  assert.throws(() => parse('not '.repeat(101) + 'a = 1'), /nesting too deep at line 1 column 401/);
  assert.throws(() => parse('('.repeat(50_000)), /nesting too deep/, 'the limit stops runaway recursion');
});

test('a long flat chain parses', () => {
  const src = Array.from({ length: 300 }, (_, i) => `a = ${i}`).join(' or ');
  const ast = parse(src);
  assert.equal(ast.type, 'or');
  assert.equal(evaluate(ast, { a: 299 }), true);
  assert.equal(evaluate(ast, { a: 300 }), false);
});

test('why a regular expression is not enough: one pattern per nesting depth', () => {
  // A regex can match balanced parentheses only up to a depth fixed when it is written.
  const balanced = (depth) => {
    let inner = '[^()]*';
    for (let i = 0; i < depth; i++) inner = `(?:[^()]|\\(${inner}\\))*`;
    return new RegExp(`^${inner}$`);
  };
  const nest = (n) => '('.repeat(n) + 'x' + ')'.repeat(n);
  const re3 = balanced(3);
  assert.equal(re3.test(nest(3)), true);
  assert.equal(re3.test(nest(4)), false, 'depth 4 is balanced but this regex cannot see it');
  assert.equal(balanced(4).test(nest(4)), true);
  // The recursive-descent parser has no such limit below MAX_DEPTH.
  assert.doesNotThrow(() => parse(nest(4).replace('x', 'a = 1')));
  assert.doesNotThrow(() => parse(nest(60).replace('x', 'a = 1')));
});

// ---- evaluator ----

const record = {
  status: 'open',
  priority: 3,
  tag: 'a',
  done: false,
  note: null,
  score: 1.5,
  user: { name: 'ann', age: 30, address: { city: 'Oslo' } },
  list: [1, 2],
};
const run = (src, rec = record) => evaluate(parse(src), rec);

test('the documented example against records', () => {
  const src = 'status = "open" and (priority > 2 or tag in ["a","b"])';
  assert.equal(run(src), true);
  assert.equal(run(src, { status: 'open', priority: 1, tag: 'b' }), true);
  assert.equal(run(src, { status: 'open', priority: 1, tag: 'c' }), false);
  assert.equal(run(src, { status: 'closed', priority: 9, tag: 'a' }), false);
  assert.equal(run(src, {}), false);
});

test('equality', () => {
  assert.equal(run('status = "open"'), true);
  assert.equal(run('status = "Open"'), false, 'strings are case sensitive');
  assert.equal(run('status != "open"'), false);
  assert.equal(run('status != "closed"'), true);
  assert.equal(run('priority = 3'), true);
  assert.equal(run('priority = 3.0'), true);
  assert.equal(run('score = 1.5'), true);
  assert.equal(run('done = false'), true);
  assert.equal(run('done = 0'), false, 'false is not 0');
  assert.equal(run('priority = "3"'), false, 'a number is not a string');
  assert.equal(run('priority = true'), false, 'a number is not a boolean');
});

test('ordering compares numbers with numbers and strings with strings', () => {
  assert.equal(run('priority > 2'), true);
  assert.equal(run('priority > 3'), false);
  assert.equal(run('priority >= 3'), true);
  assert.equal(run('priority < 4'), true);
  assert.equal(run('priority <= 2'), false);
  assert.equal(run('score < 2'), true);
  assert.equal(run('status < "pen"'), true);
  assert.equal(run('status > "pen"'), false);
  assert.equal(run('status >= "open"'), true);
  assert.equal(run('priority > "2"'), false, 'mixed types never order');
  assert.equal(run('priority < "2"'), false);
  assert.equal(run('status > 1'), false);
  assert.equal(run('done > 0'), false);
  assert.equal(run('done < true'), false, 'booleans are not ordered');
});

test('strings order by code point', () => {
  assert.equal(run('s < "b"', { s: 'a' }), true);
  assert.equal(run('s < "\\uffff"', { s: '\u{1F600}' }), false, 'U+1F600 is above U+FFFF');
  assert.equal(run('s > "\\uffff"', { s: '\u{1F600}' }), true);
  assert.equal(run('s < "ab"', { s: 'a' }), true, 'a prefix sorts first');
});

test('missing fields behave like null', () => {
  assert.equal(run('nothing = "x"'), false);
  assert.equal(run('nothing != "x"'), true);
  assert.equal(run('nothing = null'), true);
  assert.equal(run('note = null'), true);
  assert.equal(run('note != null'), false);
  assert.equal(run('status = null'), false);
  assert.equal(run('nothing > 1'), false);
  assert.equal(run('nothing < 1'), false);
  assert.equal(run('nothing in [1, 2]'), false);
  assert.equal(run('nothing in [null]'), true);
  assert.equal(run('not nothing > 1'), true);
});

test('in tests membership with the same equality as =', () => {
  assert.equal(run('tag in ["a", "b"]'), true);
  assert.equal(run('tag in ["b", "c"]'), false);
  assert.equal(run('tag in []'), false);
  assert.equal(run('priority in [1, 2, 3]'), true);
  assert.equal(run('priority in ["3"]'), false);
  assert.equal(run('done in [false]'), true);
  assert.equal(run('done in [0]'), false);
});

test('dotted names look inside nested records', () => {
  assert.equal(run('user.name = "ann"'), true);
  assert.equal(run('user.age >= 18'), true);
  assert.equal(run('user.address.city = "Oslo"'), true);
  assert.equal(run('user.address.zip = null'), true);
  assert.equal(run('user.name.first = null', record), true, 'a string has no fields');
  assert.equal(run('status.length = 4'), false, 'a string has no fields');
  assert.equal(run('nothing.at.all = null'), true);
  assert.equal(run('list.length = 2'), false, 'arrays are not searched');
});

test('not, and, or', () => {
  assert.equal(run('not status = "closed"'), true);
  assert.equal(run('not (status = "open" and priority = 3)'), false);
  assert.equal(run('not not done = false'), true);
  assert.equal(run('status = "closed" or priority = 3'), true);
  assert.equal(run('status = "closed" or priority = 4'), false);
  assert.equal(run('status = "open" and priority = 4'), false);
  assert.equal(run('priority = 3 or status = "closed" and done = true'), true, 'and before or');
  assert.equal(run('(priority = 3 or status = "closed") and done = true'), false);
});

test('prototype properties are not fields', () => {
  assert.equal(run('constructor = null', {}), true);
  assert.equal(run('toString = null', {}), true);
  assert.equal(run('__proto__ = null', {}), true);
});

test('evaluate does not change the tree and can be repeated', () => {
  const ast = parse('a = 1 and b in [2, 3]');
  const copy = structuredClone(ast);
  assert.equal(evaluate(ast, { a: 1, b: 2 }), true);
  assert.equal(evaluate(ast, { a: 1, b: 4 }), false);
  assert.equal(evaluate(ast, { a: 1, b: 3 }), true);
  assert.deepEqual(ast, copy);
});

test('and and or short-circuit in order', () => {
  // Nothing here can throw, but the result must not depend on the right side.
  assert.equal(run('priority = 3 or nothing > 1'), true);
  assert.equal(run('priority = 4 and nothing > 1'), false);
});
