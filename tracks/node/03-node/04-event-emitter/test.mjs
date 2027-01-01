import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { Emitter } = await load(import.meta.url);

test('listeners run in registration order with arguments', () => {
  const e = new Emitter();
  const seen = [];
  e.on('x', (a, b) => seen.push(['one', a, b]));
  e.on('x', (a) => seen.push(['two', a]));
  assert.equal(e.emit('x', 1, 2), true);
  assert.deepEqual(seen, [['one', 1, 2], ['two', 1]]);
});

test('emit returns false when nobody listens', () => {
  assert.equal(new Emitter().emit('nothing'), false);
});

test('on returns this for chaining', () => {
  const e = new Emitter();
  assert.equal(e.on('a', () => {}), e);
  assert.equal(e.once('a', () => {}), e);
});

test('once runs a single time', () => {
  const e = new Emitter();
  let n = 0;
  e.once('x', () => n++);
  e.emit('x');
  e.emit('x');
  assert.equal(n, 1);
  assert.equal(e.listenerCount('x'), 0);
});

test('a once listener removing itself does not skip its neighbour', () => {
  const e = new Emitter();
  const seen = [];
  e.once('x', () => seen.push('first'));
  e.on('x', () => seen.push('second'));
  e.emit('x');
  assert.deepEqual(seen, ['first', 'second']);
});

test('listeners added during emit wait for the next emit', () => {
  const e = new Emitter();
  let late = 0;
  e.on('x', () => e.on('x', () => late++));
  e.emit('x');
  assert.equal(late, 0);
  e.emit('x');
  assert.equal(late, 1);
});

test('off removes a listener, including a once by its original function', () => {
  const e = new Emitter();
  let n = 0;
  const f = () => n++;
  e.on('x', f);
  e.once('y', f);
  e.off('x', f);
  e.off('y', f);
  e.emit('x');
  e.emit('y');
  assert.equal(n, 0);
});

test('off removes only one registration, the latest', () => {
  const e = new Emitter();
  let n = 0;
  const f = () => n++;
  e.on('x', f).on('x', f);
  e.off('x', f);
  e.emit('x');
  assert.equal(n, 1);
  assert.equal(e.listenerCount('x'), 1);
});

test('unhandled error events throw', () => {
  const e = new Emitter();
  const boom = new Error('boom');
  assert.throws(() => e.emit('error', boom), (x) => x === boom);
  assert.throws(() => e.emit('error', 'text'), /Unhandled error/);
  let handled;
  e.on('error', (err) => { handled = err; });
  assert.equal(e.emit('error', boom), true);
  assert.equal(handled, boom);
});

test('a throwing listener propagates and stops later listeners', () => {
  const e = new Emitter();
  let ran = false;
  e.on('x', () => { throw new Error('bad listener'); });
  e.on('x', () => { ran = true; });
  assert.throws(() => e.emit('x'), /bad listener/);
  assert.equal(ran, false);
});
