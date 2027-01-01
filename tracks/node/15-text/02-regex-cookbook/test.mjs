import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { load } from '../../../../tools/load.mjs';
const lesson = await load(import.meta.url);
const { parseAccessLog, parseSemver, isIsoDateTime, isUuid, isSlug, extractKeyValues, splitOutsideQuotes } = lesson;

// Runs `expr` (JavaScript source, with the lesson module bound to `m`) in a worker
// thread. A regular expression stuck in backtracking cannot be interrupted, so the
// worker is terminated from outside when the time limit passes.
const moduleUrl = pathToFileURL(
  fileURLToPath(new URL(process.env.SOLUTIONS === '1' ? './solution.mjs' : './exercise.mjs', import.meta.url)),
).href;

function timed(expr, limitMs = 5000) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      `const { parentPort, workerData } = require('node:worker_threads');
       import(workerData.moduleUrl).then((m) => {
         const start = performance.now();
         const value = new Function('m', 'return ' + workerData.expr)(m);
         parentPort.postMessage({ value, ms: performance.now() - start });
       }).catch((e) => parentPort.postMessage({ error: String(e) }));`,
      { eval: true, workerData: { moduleUrl, expr } },
    );
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new Error(`still running after ${limitMs} ms (catastrophic backtracking?): ${expr.slice(0, 80)}`));
    }, limitMs);
    worker.on('message', (msg) => {
      clearTimeout(timer);
      worker.terminate();
      if (msg.error) reject(new Error(msg.error));
      else resolve(msg);
    });
    worker.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function fast(expr, expected) {
  const { value, ms } = await timed(expr);
  assert.deepEqual(value, expected, expr.slice(0, 80));
  assert.ok(ms < 1000, `took ${ms.toFixed(0)} ms: ${expr.slice(0, 80)}`);
}

// --- access log ---

const COMMON = '127.0.0.1 - frank [10/Oct/2000:13:55:36 -0700] "GET /apache_pb.gif HTTP/1.0" 200 2326';
const COMBINED = `${COMMON} "http://example.com/start.html" "Mozilla/4.08 [en] (Win98; I ;Nav)"`;

test('parseAccessLog: common log format', () => {
  assert.deepEqual(parseAccessLog(COMMON), {
    host: '127.0.0.1',
    ident: null,
    user: 'frank',
    time: '10/Oct/2000:13:55:36 -0700',
    method: 'GET',
    path: '/apache_pb.gif',
    protocol: 'HTTP/1.0',
    status: 200,
    bytes: 2326,
    referer: null,
    userAgent: null,
  });
});

test('parseAccessLog: combined log format', () => {
  const entry = parseAccessLog(COMBINED);
  assert.equal(entry.referer, 'http://example.com/start.html');
  assert.equal(entry.userAgent, 'Mozilla/4.08 [en] (Win98; I ;Nav)');
  assert.equal(entry.status, 200);
});

test('parseAccessLog: dashes mean "absent"', () => {
  const entry = parseAccessLog('10.0.0.1 - - [01/Jan/2024:00:00:00 +0000] "HEAD / HTTP/1.1" 304 - "-" "-"');
  assert.equal(entry.ident, null);
  assert.equal(entry.user, null);
  assert.equal(entry.bytes, null);
  assert.equal(entry.referer, null);
  assert.equal(entry.userAgent, null);
  assert.equal(entry.status, 304);
  assert.equal(entry.method, 'HEAD');
});

test('parseAccessLog: IPv6 host, query string, HTTP/2, ident and user set', () => {
  const entry = parseAccessLog('2001:db8::1 alice bob [31/Dec/1999:23:59:59 +0530] "POST /a%20b?x=1&y=[2] HTTP/2" 201 0');
  assert.equal(entry.host, '2001:db8::1');
  assert.equal(entry.ident, 'alice');
  assert.equal(entry.user, 'bob');
  assert.equal(entry.time, '31/Dec/1999:23:59:59 +0530');
  assert.equal(entry.method, 'POST');
  assert.equal(entry.path, '/a%20b?x=1&y=[2]');
  assert.equal(entry.protocol, 'HTTP/2');
  assert.equal(entry.bytes, 0);
});

test('parseAccessLog: escaped quotes stay inside the quoted field, backslashes are kept', () => {
  const entry = parseAccessLog(`${COMMON} "-" "curl \\"quoted\\" \\\\ end"`);
  assert.equal(entry.userAgent, 'curl \\"quoted\\" \\\\ end');
  assert.equal(entry.referer, null);
});

test('parseAccessLog: rejects malformed lines', () => {
  const bad = [
    '',
    'garbage',
    COMMON + '\n',
    COMMON + ' extra',
    COMMON + ' "only-referer"',
    COMMON + ' "ref" "agent" "third"',
    COMMON + ' "unterminated',
    COMMON.replace(' 200 ', ' 20 '),
    COMMON.replace(' 200 ', ' 2000 '),
    COMMON.replace(' 200 ', ' OK '),
    COMMON.replace('GET', 'get'),
    COMMON.replace(' HTTP/1.0', ''),
    COMMON.replace('HTTP/1.0', 'FTP/1.0'),
    COMMON.replace('[10/Oct/2000:13:55:36 -0700]', '10/Oct/2000:13:55:36 -0700'),
    COMMON.replace('13:55:36', '13:55'),
    COMMON.replace('-0700', '0700'),
    COMMON.replace('127.0.0.1 - frank', '127.0.0.1 frank'),
    COMMON.replace(' 2326', ''),
    COMMON.replace('"GET /apache_pb.gif HTTP/1.0"', 'GET /apache_pb.gif HTTP/1.0'),
    COMMON.replace('GET /apache_pb.gif', 'GET  /apache_pb.gif'),
    ' ' + COMMON,
  ];
  for (const line of bad) assert.equal(parseAccessLog(line), null, JSON.stringify(line));
});

test('parseAccessLog: adversarial input finishes quickly', async () => {
  const head = '1.2.3.4 - - [10/Oct/2000:13:55:36 -0700] ';
  await fast(`m.parseAccessLog(${JSON.stringify(head)} + '"GET ' + '/'.repeat(100000))`, null);
  await fast(`m.parseAccessLog(${JSON.stringify(head)} + '"GET / HTTP/1.1" 200 5 "' + '\\\\'.repeat(100000))`, null);
  await fast(`m.parseAccessLog(${JSON.stringify(head)} + '"GET / HTTP/1.1" 200 5 "a" "' + 'a\\\\\\\\'.repeat(50000))`, null);
  await fast(`m.parseAccessLog(' '.repeat(100000))`, null);
  await fast(`m.parseAccessLog('- '.repeat(50000) + '[')`, null);
  await fast(`m.parseAccessLog('a'.repeat(100000))`, null);
});

// --- semantic versions ---

test('parseSemver: valid versions', () => {
  const v = (major, minor, patch, prerelease = [], build = []) => ({ major, minor, patch, prerelease, build });
  const cases = [
    ['0.0.0', v(0, 0, 0)],
    ['1.2.3', v(1, 2, 3)],
    ['10.20.30', v(10, 20, 30)],
    ['1.0.0-alpha', v(1, 0, 0, ['alpha'])],
    ['1.0.0-alpha.1', v(1, 0, 0, ['alpha', '1'])],
    ['1.0.0-0.3.7', v(1, 0, 0, ['0', '3', '7'])],
    ['1.0.0-x.7.z.92', v(1, 0, 0, ['x', '7', 'z', '92'])],
    ['1.0.0-x-y-z.--', v(1, 0, 0, ['x-y-z', '--'])],
    ['1.0.0-0a', v(1, 0, 0, ['0a'])],
    ['1.0.0-a-0', v(1, 0, 0, ['a-0'])],
    ['1.0.0+20130313144700', v(1, 0, 0, [], ['20130313144700'])],
    ['1.0.0-beta+exp.sha.5114f85', v(1, 0, 0, ['beta'], ['exp', 'sha', '5114f85'])],
    ['1.0.0+001', v(1, 0, 0, [], ['001'])],
    ['1.0.0-rc.1+build.1', v(1, 0, 0, ['rc', '1'], ['build', '1'])],
    ['1.2.3----RC-SNAPSHOT.12.9.1--.12+788', v(1, 2, 3, ['---RC-SNAPSHOT', '12', '9', '1--', '12'], ['788'])],
  ];
  for (const [text, expected] of cases) assert.deepEqual(parseSemver(text), expected, text);
});

test('parseSemver: invalid versions', () => {
  const bad = [
    '', '1', '1.2', '1.2.3.4', 'v1.2.3', '1.2.3 ', ' 1.2.3', '1.2.3\n', '01.2.3', '1.02.3', '1.2.03',
    '-1.2.3', '1.2.-3', '1.2.3-', '1.2.3+', '1.2.3-+', '1.2.3-.', '1.2.3-a..b', '1.2.3-a.', '1.2.3-.a',
    '1.2.3-01', '1.2.3-a.01', '1.2.3-a_b', '1.2.3+a_b', '1.2.3+a..b', '1.2.3+.a', '1.2.3-alpha+',
    '1.2.3+build+more', '1.2.3-a+b-c+d', '1.2.x', 'a.b.c', '1..3', '1.2.3-\u00e9', '1.2.\u0663',
    '\u0661.2.3',
  ];
  for (const text of bad) assert.equal(parseSemver(text), null, JSON.stringify(text));
});

test('parseSemver: build metadata may have leading zeros, prerelease numbers may not', () => {
  assert.notEqual(parseSemver('1.0.0+0001'), null);
  assert.equal(parseSemver('1.0.0-0001'), null);
  assert.notEqual(parseSemver('1.0.0-0'), null);
});

test('parseSemver: adversarial input finishes quickly', async () => {
  await fast(`m.parseSemver('1.2.3-' + '0'.repeat(100000) + '!')`, null);
  await fast(`m.parseSemver('1.2.3-' + 'a.'.repeat(50000) + '!')`, null);
  await fast(`m.parseSemver('1.2.3+' + 'a-'.repeat(50000) + '.')`, null);
  await fast(`m.parseSemver('1.'.repeat(50000))`, null);
  await fast(`m.parseSemver('1.2.3-' + '1'.repeat(50000) + '.' + '-'.repeat(50000) + '_')`, null);
  await fast(`m.parseSemver('9'.repeat(100000))`, null);
});

// --- ISO 8601 ---

test('isIsoDateTime: accepts valid syntax', () => {
  const good = [
    '2024-01-01', '0000-01-01', '9999-12-31', '2024-02-30', '2024-04-31',
    '2024-01-01T00:00', '2024-01-01T23:59', '2024-01-01T10:30:00', '2024-01-01T10:30:59', '2016-12-31T23:59:60',
    '2024-01-01T10:30:00Z', '2024-01-01T10:30Z', '2024-01-01T10:30:00.5', '2024-01-01T10:30:00.123456789Z',
    '2024-01-01T10:30:00+01:00', '2024-01-01T10:30:00-08:00', '2024-01-01T10:30+05:30', '2024-01-01T10:30:00+00:00',
    '2024-01-01T10:30:00-23:59',
  ];
  for (const text of good) assert.equal(isIsoDateTime(text), true, text);
});

test('isIsoDateTime: rejects invalid syntax', () => {
  const bad = [
    '', '2024', '2024-01', '24-01-01', '2024-1-1', '2024-001', '20240101', '2024/01/01', '2024-00-10', '2024-13-01',
    '2024-01-00', '2024-01-32', '2024-01-01 ', ' 2024-01-01', '2024-01-01\n', '2024-01-01T', '2024-01-01T10',
    '2024-01-01T10:3', '2024-01-01T24:00', '2024-01-01T10:60', '2024-01-01T10:30:61', '2024-01-01T10:30:',
    '2024-01-01T10:30:00.', '2024-01-01T10:30.5', '2024-01-01t10:30', '2024-01-01 10:30', '2024-01-01T10:30:00z',
    '2024-01-01T10:30:00+0100', '2024-01-01T10:30:00+01', '2024-01-01T10:30:00+24:00', '2024-01-01T10:30:00+01:60',
    '2024-01-01T10:30:00 +01:00', '2024-01-01Z', '2024-01-01+01:00', '2024-01-01T10:30:00ZZ', '2024-01-01T10:30:00,5',
    '\u0662024-01-01', '2024-01-01T10:30:00Z\n',
  ];
  for (const text of bad) assert.equal(isIsoDateTime(text), false, JSON.stringify(text));
});

test('isIsoDateTime: adversarial input finishes quickly', async () => {
  await fast(`m.isIsoDateTime('2024-01-01T10:00:00.' + '0'.repeat(100000) + 'x')`, false);
  await fast(`m.isIsoDateTime('0'.repeat(100000))`, false);
  await fast(`m.isIsoDateTime('2024-01-01T10:00:00' + '+01:00'.repeat(20000))`, false);
});

// --- UUID ---

test('isUuid: accepts versions 1 to 8 with an RFC 4122/9562 variant, either case', () => {
  const good = [
    '123e4567-e89b-12d3-a456-426614174000',
    '550e8400-e29b-41d4-a716-446655440000',
    '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
    '6BA7B810-9DAD-11D1-80B4-00C04FD430C8',
    '6ba7B810-9DaD-11d1-80b4-00C04fd430c8',
    '01890a5d-ac96-774b-bcce-b302099a8057',
    '018f0a5d-ac96-8b4b-9cce-b302099a8057',
    'f47ac10b-58cc-3372-a567-0e02b2c3d479',
    'f47ac10b-58cc-5372-b567-0e02b2c3d479',
  ];
  for (const text of good) assert.equal(isUuid(text), true, text);
});

test('isUuid: rejects everything else', () => {
  const bad = [
    '', 'not-a-uuid', '00000000-0000-0000-0000-000000000000', 'ffffffff-ffff-ffff-ffff-ffffffffffff',
    '123e4567-e89b-02d3-a456-426614174000', '123e4567-e89b-92d3-a456-426614174000',
    '123e4567-e89b-12d3-c456-426614174000', '123e4567-e89b-12d3-0456-426614174000',
    '123e4567e89b12d3a456426614174000', '{123e4567-e89b-12d3-a456-426614174000}',
    'urn:uuid:123e4567-e89b-12d3-a456-426614174000',
    '123e4567-e89b-12d3-a456-42661417400', '123e4567-e89b-12d3-a456-4266141740000',
    '123e456-e89b-12d3-a456-426614174000', '123e4567-e89-12d3-a456-426614174000',
    '123e4567-e89b-12d3-a45-6426614174000', '123e4567-e89b-12d3-a456-42661417400g',
    '123e4567-e89b-12d3-a456-426614174000 ', ' 123e4567-e89b-12d3-a456-426614174000',
    '123e4567-e89b-12d3-a456-426614174000\n', '123e4567_e89b_12d3_a456_426614174000',
    '123e4567-e89b-12d3-a456-42661417400\u0660',
  ];
  for (const text of bad) assert.equal(isUuid(text), false, JSON.stringify(text));
});

test('isUuid: adversarial input finishes quickly', async () => {
  await fast(`m.isUuid('a'.repeat(100000))`, false);
  await fast(`m.isUuid('0123456789abcdef-'.repeat(10000))`, false);
  await fast(`m.isUuid('123e4567-e89b-12d3-a456-426614174000'.repeat(5000))`, false);
});

// --- slug ---

test('isSlug: accepts lowercase words joined by single hyphens', () => {
  const good = ['a', '0', 'hello', 'hello-world', 'a-b-c', '2024-review', 'v1-2-3', '123', 'a'.repeat(64), `${'ab-'.repeat(21)}a`];
  for (const text of good) assert.equal(isSlug(text), true, text);
});

test('isSlug: rejects everything else', () => {
  const bad = [
    '', '-', '--', '-a', 'a-', 'a--b', 'Hello', 'helloWorld', 'hello_world', 'hello world', ' hello', 'hello ',
    'hello\n', 'caf\u00e9', 'a.b', 'a/b', 'a+b', 'a'.repeat(65), `${'ab-'.repeat(22)}a`, '\u0663', '\u00e9-a',
  ];
  for (const text of bad) assert.equal(isSlug(text), false, JSON.stringify(text));
});

test('isSlug: adversarial input finishes quickly', async () => {
  await fast(`m.isSlug('a'.repeat(60) + '!')`, false);
  await fast(`m.isSlug('a-'.repeat(30) + '!')`, false);
  await fast(`m.isSlug('a'.repeat(100000) + '!')`, false);
  await fast(`m.isSlug('a-'.repeat(50000) + '!')`, false);
  await fast(`m.isSlug('-'.repeat(100000))`, false);
});

// --- key=value pairs ---

test('extractKeyValues: bare and quoted values', () => {
  assert.deepEqual(extractKeyValues('a=1 b=two c="three four"'), [['a', '1'], ['b', 'two'], ['c', 'three four']]);
  assert.deepEqual(extractKeyValues('level=info msg="user logged in" user_id=42'), [
    ['level', 'info'],
    ['msg', 'user logged in'],
    ['user_id', '42'],
  ]);
});

test('extractKeyValues: empty quoted value, equals signs inside values, dotted and dashed keys', () => {
  assert.deepEqual(extractKeyValues('a="" b=x=y url=http://h/p?q=1&r=2'), [['a', ''], ['b', 'x=y'], ['url', 'http://h/p?q=1&r=2']]);
  assert.deepEqual(extractKeyValues('http.status=200 x-request-id=abc _k=1 K9=v'), [
    ['http.status', '200'],
    ['x-request-id', 'abc'],
    ['_k', '1'],
    ['K9', 'v'],
  ]);
});

test('extractKeyValues: a quoted value protects what is inside it', () => {
  assert.deepEqual(extractKeyValues('msg="a=1 b=2" c=3'), [['msg', 'a=1 b=2'], ['c', '3']]);
  assert.deepEqual(extractKeyValues('msg="x, y = z"'), [['msg', 'x, y = z']]);
});

test('extractKeyValues: \\" and \\\\ are unescaped, other backslashes are kept', () => {
  assert.deepEqual(extractKeyValues('m="say \\"hi\\"" n="a\\\\b" o="c\\nd"'), [['m', 'say "hi"'], ['n', 'a\\b'], ['o', 'c\\nd']]);
  assert.deepEqual(extractKeyValues('m="ends with backslash\\\\" z=1'), [['m', 'ends with backslash\\'], ['z', '1']]);
});

test('extractKeyValues: whitespace between pairs may be any run of spaces, tabs or newlines', () => {
  assert.deepEqual(extractKeyValues('  a=1\t\tb=2\nc=3  '), [['a', '1'], ['b', '2'], ['c', '3']]);
});

test('extractKeyValues: duplicates are kept in order', () => {
  assert.deepEqual(extractKeyValues('a=1 a=2 a=1'), [['a', '1'], ['a', '2'], ['a', '1']]);
});

test('extractKeyValues: text that is not a pair is skipped', () => {
  assert.deepEqual(extractKeyValues(''), []);
  assert.deepEqual(extractKeyValues('hello world'), []);
  assert.deepEqual(extractKeyValues('hello a=1 world b=2'), [['a', '1'], ['b', '2']]);
  assert.deepEqual(extractKeyValues('=1 2a=3 -k=4 a b= =c'), []);
  assert.deepEqual(extractKeyValues('x=  y=1'), [['y', '1']]);
  assert.deepEqual(extractKeyValues('a="unterminated b=2'), [['b', '2']]);
  assert.deepEqual(extractKeyValues('xa=1 a=2'), [['xa', '1'], ['a', '2']]);
  assert.deepEqual(extractKeyValues('a="x"b=2'), [['a', 'x']]);
  assert.deepEqual(extractKeyValues('key==1'), [['key', '=1']]);
});

test('extractKeyValues: adversarial input finishes quickly', async () => {
  await fast(`m.extractKeyValues('a="' + '\\\\'.repeat(100000))`, []);
  await fast(`m.extractKeyValues('a="' + '\\\\'.repeat(40) + 'x')`, []);
  await fast(`m.extractKeyValues('k="' + 'a'.repeat(100000))`, []);
  await fast(`m.extractKeyValues('a'.repeat(100000))`, []);
  await fast(`m.extractKeyValues('a'.repeat(100000) + '=')`, []);
  await fast(`m.extractKeyValues('a=1 '.repeat(50000)).length`, 50000);
  await fast(`m.extractKeyValues('a="b" '.repeat(30000)).length`, 30000);
  await fast(`m.extractKeyValues('a '.repeat(100000) + 'b=1')`, [['b', '1']]);
});

// --- split outside quotes ---

test('splitOutsideQuotes: plain fields', () => {
  assert.deepEqual(splitOutsideQuotes('a,b,c'), ['a', 'b', 'c']);
  assert.deepEqual(splitOutsideQuotes('single'), ['single']);
  assert.deepEqual(splitOutsideQuotes(' a , b '), [' a ', ' b ']);
});

test('splitOutsideQuotes: empty fields are kept', () => {
  assert.deepEqual(splitOutsideQuotes(''), ['']);
  assert.deepEqual(splitOutsideQuotes(','), ['', '']);
  assert.deepEqual(splitOutsideQuotes('a,'), ['a', '']);
  assert.deepEqual(splitOutsideQuotes(',a'), ['', 'a']);
  assert.deepEqual(splitOutsideQuotes('a,,b'), ['a', '', 'b']);
  assert.deepEqual(splitOutsideQuotes(',,,'), ['', '', '', '']);
});

test('splitOutsideQuotes: commas inside double quotes do not split, quotes are kept', () => {
  assert.deepEqual(splitOutsideQuotes('a,"b,c",d'), ['a', '"b,c"', 'd']);
  assert.deepEqual(splitOutsideQuotes('"a,b"'), ['"a,b"']);
  assert.deepEqual(splitOutsideQuotes('"a,b","c,d"'), ['"a,b"', '"c,d"']);
  assert.deepEqual(splitOutsideQuotes('"",""'), ['""', '""']);
  assert.deepEqual(splitOutsideQuotes('x"a,b"y,z'), ['x"a,b"y', 'z']);
  assert.deepEqual(splitOutsideQuotes('"a,b",'), ['"a,b"', '']);
  assert.deepEqual(splitOutsideQuotes('"a\nb",c'), ['"a\nb"', 'c']);
});

test('splitOutsideQuotes: a doubled quote inside a quoted field stays in the field', () => {
  assert.deepEqual(splitOutsideQuotes('"say ""hi, there""",x'), ['"say ""hi, there"""', 'x']);
  assert.deepEqual(splitOutsideQuotes('"a"",b",c'), ['"a"",b"', 'c']);
});

test('splitOutsideQuotes: single quotes are ordinary characters', () => {
  assert.deepEqual(splitOutsideQuotes("it's,fine,'a,b'"), ["it's", 'fine', "'a", "b'"]);
});

test('splitOutsideQuotes: an unterminated quote swallows the rest of the line', () => {
  assert.deepEqual(splitOutsideQuotes('a,"b,c'), ['a', '"b,c']);
  assert.deepEqual(splitOutsideQuotes('"'), ['"']);
  assert.deepEqual(splitOutsideQuotes('a,",,'), ['a', '",,']);
});

test('splitOutsideQuotes: adversarial input finishes quickly', async () => {
  await fast(`m.splitOutsideQuotes('"' + 'a'.repeat(100000)).length`, 1);
  await fast(`m.splitOutsideQuotes('a,'.repeat(50000)).length`, 50001);
  await fast(`m.splitOutsideQuotes('"a,'.repeat(30000)).length`, 15001);
  await fast(`m.splitOutsideQuotes('"",'.repeat(30000)).length`, 30001);
  await fast(`m.splitOutsideQuotes('a'.repeat(100000) + ',' + '"'.repeat(99999)).length`, 2);
  await fast(`m.splitOutsideQuotes(',' .repeat(100000)).length`, 100001);
});
