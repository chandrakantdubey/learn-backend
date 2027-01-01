import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { load } from '../../../../tools/load.mjs';
const { WebhookError, signWebhook, verifyWebhook, createReplayGuard } = await load(import.meta.url);

const SECRET = 'whsec_test';
const T = 1_700_000_000;
const now = () => T * 1000;
const body = '{"id":"evt_1","type":"invoice.paid"}';
const code = (c) => (e) => e instanceof WebhookError && e.code === c;

test('signWebhook matches an independent HMAC over "t.body"', () => {
  const header = signWebhook(body, SECRET, { timestamp: T });
  const expected = createHmac('sha256', SECRET).update(`${T}.${body}`).digest('hex');
  assert.equal(header, `t=${T},v1=${expected}`);
  assert.equal(signWebhook(Buffer.from(body), SECRET, { timestamp: T }), header);
});

test('signWebhook defaults the timestamp to now in seconds', () => {
  const before = Math.floor(Date.now() / 1000);
  const t = Number(/t=(\d+)/.exec(signWebhook('x', SECRET))[1]);
  assert.ok(t >= before && t <= before + 2);
});

test('verify accepts a fresh, correctly signed request', () => {
  assert.equal(verifyWebhook(body, signWebhook(body, SECRET, { timestamp: T }), SECRET, { now }), true);
  assert.equal(verifyWebhook(Buffer.from(body), signWebhook(body, SECRET, { timestamp: T }), SECRET, { now }), true);
});

test('any change to the body breaks the signature', () => {
  const header = signWebhook(body, SECRET, { timestamp: T });
  assert.throws(() => verifyWebhook(body.replace('paid', 'void'), header, SECRET, { now }), code('bad_signature'));
  assert.throws(() => verifyWebhook(JSON.stringify(JSON.parse(body), null, 2), header, SECRET, { now }), code('bad_signature'));
});

test('wrong secret is bad_signature', () => {
  assert.throws(() => verifyWebhook(body, signWebhook(body, 'other', { timestamp: T }), SECRET, { now }), code('bad_signature'));
});

test('the timestamp is part of the signed content', () => {
  const header = signWebhook(body, SECRET, { timestamp: T });
  const forged = header.replace(`t=${T}`, `t=${T + 10}`);
  assert.throws(() => verifyWebhook(body, forged, SECRET, { now }), code('bad_signature'));
});

test('stale and future timestamps are rejected, within tolerance accepted', () => {
  const old = signWebhook(body, SECRET, { timestamp: T - 301 });
  assert.throws(() => verifyWebhook(body, old, SECRET, { now }), code('stale'));
  const edge = signWebhook(body, SECRET, { timestamp: T - 300 });
  assert.equal(verifyWebhook(body, edge, SECRET, { now }), true);
  const future = signWebhook(body, SECRET, { timestamp: T + 301 });
  assert.throws(() => verifyWebhook(body, future, SECRET, { now }), code('stale'));
  assert.equal(verifyWebhook(body, old, SECRET, { now, toleranceSec: 600 }), true);
});

test('stale + bad signature reports stale; fresh + bad signature reports bad_signature', () => {
  assert.throws(() => verifyWebhook(body, `t=${T - 9999},v1=${'0'.repeat(64)}`, SECRET, { now }), code('stale'));
  assert.throws(() => verifyWebhook(body, `t=${T},v1=${'0'.repeat(64)}`, SECRET, { now }), code('bad_signature'));
});

test('malformed headers', () => {
  for (const h of [undefined, null, '', 'garbage', `v1=${'a'.repeat(64)}`, `t=${T}`, `t=abc,v1=${'a'.repeat(64)}`, `t=${T}.5,v1=${'a'.repeat(64)}`, `t=-5,v1=x`]) {
    assert.throws(() => verifyWebhook(body, h, SECRET, { now }), code('malformed'), String(h));
  }
});

test('malformed hex in v1 simply does not match', () => {
  for (const sig of ['zz', 'abc', '', 'g'.repeat(64), 'a'.repeat(63), 'a'.repeat(65)]) {
    assert.throws(() => verifyWebhook(body, `t=${T},v1=${sig}`, SECRET, { now }), (e) => e instanceof WebhookError && ['bad_signature', 'malformed'].includes(e.code), sig);
  }
});

test('secret rotation: any v1 signature and any configured secret may match', () => {
  const oldSig = signWebhook(body, 'old-secret', { timestamp: T }).split(',')[1];
  const newSig = signWebhook(body, 'new-secret', { timestamp: T }).split(',')[1];
  const header = `t=${T},${oldSig},${newSig}`;
  assert.equal(verifyWebhook(body, header, 'new-secret', { now }), true);
  assert.equal(verifyWebhook(body, header, 'old-secret', { now }), true);
  assert.equal(verifyWebhook(body, `t=${T},${oldSig}`, ['new-secret', 'old-secret'], { now }), true);
  assert.throws(() => verifyWebhook(body, header, ['unrelated'], { now }), code('bad_signature'));
});

test('replay guard: first time true, repeats false, TTL expiry allows reuse', () => {
  let t = 0;
  const guard = createReplayGuard({ ttlMs: 1000, now: () => t });
  assert.equal(guard.firstTime('evt_1'), true);
  assert.equal(guard.firstTime('evt_1'), false);
  assert.equal(guard.firstTime('evt_2'), true);
  t = 999;
  assert.equal(guard.firstTime('evt_1'), false);
  t = 1000;
  assert.equal(guard.firstTime('evt_1'), true);
});

test('replay guard purges expired ids so memory stays bounded', () => {
  let t = 0;
  const guard = createReplayGuard({ ttlMs: 10, now: () => t });
  for (let i = 0; i < 1000; i++) {
    t = i * 20;
    guard.firstTime(`evt_${i}`);
  }
  t = 1_000_000;
  assert.equal(guard.firstTime('evt_0'), true);
});
