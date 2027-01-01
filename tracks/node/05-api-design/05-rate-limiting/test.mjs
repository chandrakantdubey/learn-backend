import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createTokenBucket, rateLimitHeaders } = await load(import.meta.url);

function clock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

test('a new key starts full and allows a burst up to capacity', () => {
  const c = clock();
  const b = createTokenBucket({ capacity: 3, refillPerSec: 1, now: c.now });
  assert.deepEqual(b.take('u'), { allowed: true, remaining: 2, retryAfterMs: 0 });
  assert.deepEqual(b.take('u'), { allowed: true, remaining: 1, retryAfterMs: 0 });
  assert.deepEqual(b.take('u'), { allowed: true, remaining: 0, retryAfterMs: 0 });
  assert.deepEqual(b.take('u'), { allowed: false, remaining: 0, retryAfterMs: 1000 });
});

test('denied calls do not consume tokens', () => {
  const c = clock();
  const b = createTokenBucket({ capacity: 1, refillPerSec: 1, now: c.now });
  b.take('u');
  for (let i = 0; i < 5; i++) assert.equal(b.take('u').allowed, false);
  c.advance(1000);
  assert.equal(b.take('u').allowed, true);
});

test('tokens refill over time, capped at capacity', () => {
  const c = clock();
  const b = createTokenBucket({ capacity: 2, refillPerSec: 2, now: c.now });
  b.take('u'); b.take('u');
  c.advance(250);
  assert.equal(b.take('u').allowed, false);
  c.advance(250);
  assert.equal(b.take('u').allowed, true);
  c.advance(3_600_000);
  assert.equal(b.take('u').remaining, 1);
});

test('retryAfterMs accounts for partially refilled tokens', () => {
  const c = clock();
  const b = createTokenBucket({ capacity: 1, refillPerSec: 1, now: c.now });
  b.take('u');
  c.advance(400);
  assert.equal(b.take('u').retryAfterMs, 600);
});

test('keys are independent', () => {
  const c = clock();
  const b = createTokenBucket({ capacity: 1, refillPerSec: 1, now: c.now });
  assert.equal(b.take('a').allowed, true);
  assert.equal(b.take('b').allowed, true);
  assert.equal(b.take('a').allowed, false);
});

test('cost greater than 1, and cost above capacity', () => {
  const c = clock();
  const b = createTokenBucket({ capacity: 5, refillPerSec: 1, now: c.now });
  assert.equal(b.take('u', 3).remaining, 2);
  const denied = b.take('u', 4);
  assert.equal(denied.allowed, false);
  assert.equal(denied.retryAfterMs, 2000);
  assert.throws(() => b.take('u', 6), RangeError);
});

test('sweep removes fully refilled buckets only', () => {
  const c = clock();
  const b = createTokenBucket({ capacity: 2, refillPerSec: 1, now: c.now });
  b.take('a'); b.take('b'); b.take('b');
  assert.equal(b.size, 2);
  c.advance(1000);
  assert.equal(b.sweep(), 1); // a is full again, b is not
  assert.equal(b.size, 1);
  c.advance(5000);
  assert.equal(b.sweep(), 1);
  assert.equal(b.size, 0);
});

test('a clock that moves backwards does not mint tokens', () => {
  const c = clock(10_000);
  const b = createTokenBucket({ capacity: 1, refillPerSec: 1, now: c.now });
  b.take('u');
  c.advance(-5000);
  assert.equal(b.take('u').allowed, false);
});

test('rateLimitHeaders', () => {
  assert.deepEqual(rateLimitHeaders({ allowed: true, remaining: 4, retryAfterMs: 0 }, 5), { 'RateLimit-Limit': '5', 'RateLimit-Remaining': '4' });
  assert.deepEqual(rateLimitHeaders({ allowed: false, remaining: 0, retryAfterMs: 1200 }, 5), { 'RateLimit-Limit': '5', 'RateLimit-Remaining': '0', 'Retry-After': '2' });
  assert.equal(rateLimitHeaders({ allowed: false, remaining: 0, retryAfterMs: 10 }, 5)['Retry-After'], '1');
});
