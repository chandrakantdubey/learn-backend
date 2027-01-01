import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createLogger } = await load(import.meta.url);

const FIXED = new Date('2024-05-01T12:00:00.000Z');
function make(options = {}) {
  const lines = [];
  const logger = createLogger({ write: (l) => lines.push(l), now: () => FIXED, ...options });
  return { logger, lines, parsed: () => lines.map((l) => JSON.parse(l)) };
}

test('writes one JSON line with level, time, msg and fields in that order', () => {
  const { logger, lines } = make();
  logger.info('payment failed', { orderId: 7, amount: 12.5 });
  assert.equal(lines.length, 1);
  assert.equal(lines[0], '{"level":"info","time":"2024-05-01T12:00:00.000Z","msg":"payment failed","orderId":7,"amount":12.5}');
  assert.equal(lines[0].includes('\n'), false);
});

test('level filtering', () => {
  const { logger, lines } = make({ level: 'warn' });
  logger.debug('d'); logger.info('i'); logger.warn('w'); logger.error('e');
  assert.deepEqual(lines.map((l) => JSON.parse(l).level), ['warn', 'error']);
  const dbg = make({ level: 'debug' });
  dbg.logger.debug('d');
  assert.equal(dbg.lines.length, 1);
});

test('base bindings and child loggers accumulate; fields override base', () => {
  const { logger, parsed } = make({ base: { service: 'api' } });
  const req = logger.child({ requestId: 'r1' });
  const user = req.child({ userId: 42 });
  user.info('hello', { service: 'override' });
  req.info('plain');
  const [a, b] = parsed();
  assert.deepEqual(a, { level: 'info', time: FIXED.toISOString(), msg: 'hello', service: 'override', requestId: 'r1', userId: 42 });
  assert.deepEqual(b, { level: 'info', time: FIXED.toISOString(), msg: 'plain', service: 'api', requestId: 'r1' });
});

test('level, time and msg cannot be overridden by fields', () => {
  const { logger, parsed } = make();
  logger.info('real', { level: 'fatal', time: 'yesterday', msg: 'fake' });
  const [r] = parsed();
  assert.equal(r.level, 'info');
  assert.equal(r.time, FIXED.toISOString());
  assert.equal(r.msg, 'real');
});

test('child loggers inherit level and redaction settings', () => {
  const { logger, parsed } = make({ level: 'error', redact: ['ssn'] });
  const c = logger.child({ a: 1 });
  c.info('hidden');
  c.error('shown', { ssn: '123', password: 'visible-since-not-configured' });
  const out = parsed();
  assert.equal(out.length, 1);
  assert.equal(out[0].ssn, '[REDACTED]');
  assert.equal(out[0].password, 'visible-since-not-configured');
});

test('sensitive keys are redacted at any depth, case-insensitively, including in arrays', () => {
  const { logger, parsed } = make();
  logger.info('req', {
    password: 'p1',
    headers: { Authorization: 'Bearer abc', 'x-ok': 'fine', Cookie: 'sid=1' },
    users: [{ name: 'a', Token: 't2' }],
    deep: { a: { b: { secret: 's3' } } },
  });
  const [r] = parsed();
  assert.equal(r.password, '[REDACTED]');
  assert.deepEqual(r.headers, { Authorization: '[REDACTED]', 'x-ok': 'fine', Cookie: '[REDACTED]' });
  assert.deepEqual(r.users, [{ name: 'a', Token: '[REDACTED]' }]);
  assert.equal(r.deep.a.b.secret, '[REDACTED]');
});

test('base bindings are redacted too', () => {
  const { logger, lines } = make({ base: { token: 'abc123' } });
  logger.info('x');
  assert.equal(lines[0].includes('abc123'), false);
});

test('errors are serialized with type, message, stack and cause', () => {
  const { logger, parsed } = make();
  const cause = new TypeError('inner');
  const err = new Error('outer', { cause });
  logger.error('failed', { err });
  const [r] = parsed();
  assert.equal(r.err.type, 'Error');
  assert.equal(r.err.message, 'outer');
  assert.match(r.err.stack, /Error: outer/);
  assert.equal(r.err.cause.type, 'TypeError');
  assert.equal(r.err.cause.message, 'inner');
});

test('nested errors are serialized as well', () => {
  const { logger, parsed } = make();
  logger.error('batch', { results: [{ error: new RangeError('bad') }] });
  assert.equal(parsed()[0].results[0].error.type, 'RangeError');
});

test('circular references and BigInt do not throw', () => {
  const { logger, lines, parsed } = make();
  const loop = { name: 'loop' };
  loop.self = loop;
  assert.doesNotThrow(() => logger.info('weird', { loop, big: 12345678901234567890n }));
  const [r] = parsed();
  assert.equal(r.loop.self, '[Circular]');
  assert.equal(r.big, '12345678901234567890');
  assert.equal(lines.length, 1);
});

test('shared (non-circular) references are not marked circular', () => {
  const { logger, parsed } = make();
  const shared = { v: 1 };
  logger.info('x', { a: shared, b: shared });
  assert.deepEqual(parsed()[0].b, { v: 1 });
});

test('the logger never throws, even when write fails or input is hostile', () => {
  const logger = createLogger({ write: () => { throw new Error('disk full'); } });
  assert.doesNotThrow(() => logger.info('x'));
  const hostile = { get boom() { throw new Error('getter'); } };
  const { logger: l2 } = make();
  assert.doesNotThrow(() => l2.info('x', hostile));
});
