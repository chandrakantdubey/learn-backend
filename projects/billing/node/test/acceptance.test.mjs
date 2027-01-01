import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../../tools/project.mjs';
const { BillingError, createBilling } = await loadProject(import.meta.url);

const DAY = 24 * 60 * 60 * 1000;
const PERIOD = 30 * DAY;
const START = Date.UTC(2024, 0, 1);
const PLANS = { basic: { priceCents: 1000, periodMs: PERIOD }, pro: { priceCents: 3000, periodMs: PERIOD } };

function setup({ script = [], plans = PLANS } = {}) {
  const clock = { t: START };
  const calls = [];
  // script: array of 'ok' | 'decline' | 'throw' consumed per charge; after it runs out everything succeeds
  const queue = [...script];
  const gateway = {
    async charge(request) {
      calls.push(request);
      const step = queue.shift() ?? 'ok';
      if (typeof step === 'function') return step(request);
      if (step === 'throw') throw new Error('gateway timeout');
      if (step === 'decline') return { ok: false, reason: 'card_declined' };
      return { ok: true, chargeId: `ch_${calls.length}` };
    },
  };
  const billing = createBilling({ plans, gateway, now: () => clock.t });
  return { billing, calls, clock, at: (ms) => { clock.t = START + ms; }, advance: (ms) => { clock.t += ms; } };
}

const code = (c) => (e) => e instanceof BillingError && e.code === c;
const types = (events) => events.map((e) => e.type);

// ------------------------------------------------------------------ subscribing

test('subscribe without a trial charges the first period immediately', async () => {
  const { billing, calls } = setup();
  const sub = await billing.subscribe('c1', 'basic');
  assert.deepEqual(sub, {
    customerId: 'c1', planId: 'basic', status: 'active', periodStart: START, periodEnd: START + PERIOD, trialEnd: null, cancelAtPeriodEnd: false,
    creditCents: 0, failedAttempts: 0, nextRetryAt: null, canceledAt: null, cancelReason: null,
  });
  assert.equal(calls.length, 1);
  assert.deepEqual({ customerId: calls[0].customerId, amountCents: calls[0].amountCents, idempotencyKey: calls[0].idempotencyKey }, { customerId: 'c1', amountCents: 1000, idempotencyKey: 'inv_1:1' });
  assert.equal(typeof calls[0].description, 'string');
  const [inv] = billing.invoices('c1');
  assert.deepEqual(inv, { id: 'inv_1', customerId: 'c1', status: 'paid', lines: [{ description: 'basic subscription', amountCents: 1000 }], totalCents: 1000, attempts: 1, periodStart: START, periodEnd: START + PERIOD, createdAt: START, paidAt: START });
  assert.deepEqual(billing.getSubscription('c1'), sub);
});

test('subscribe validation', async () => {
  const { billing } = setup();
  await assert.rejects(billing.subscribe('c1', 'platinum'), code('unknown_plan'));
  await billing.subscribe('c1', 'basic');
  await assert.rejects(billing.subscribe('c1', 'pro'), code('already_subscribed'));
  assert.equal(billing.getSubscription('nobody'), undefined);
  assert.deepEqual(billing.invoices('nobody'), []);
});

test('a declined first payment throws, creates no subscription and keeps a void invoice', async () => {
  const { billing } = setup({ script: ['decline'] });
  await assert.rejects(billing.subscribe('c1', 'basic'), code('payment_failed'));
  assert.equal(billing.getSubscription('c1'), undefined);
  assert.deepEqual(billing.invoices('c1').map((i) => [i.status, i.attempts]), [['void', 1]]);
  await billing.subscribe('c1', 'basic');
  assert.equal(billing.getSubscription('c1').status, 'active');
});

test('a free trial does not charge until it ends', async () => {
  const { billing, calls, at } = setup();
  const sub = await billing.subscribe('c1', 'basic', { trialDays: 14 });
  assert.deepEqual([sub.status, sub.trialEnd, sub.periodEnd], ['trialing', START + 14 * DAY, START + 14 * DAY]);
  assert.equal(calls.length, 0);
  assert.deepEqual(billing.invoices('c1'), []);
  at(14 * DAY - 1);
  assert.deepEqual(await billing.runBilling(), []);
  assert.equal(calls.length, 0);

  at(14 * DAY);
  const events = await billing.runBilling();
  assert.deepEqual(events, [{ type: 'trial_converted', customerId: 'c1', invoiceId: 'inv_1', at: START + 14 * DAY }]);
  const converted = billing.getSubscription('c1');
  assert.deepEqual([converted.status, converted.periodStart, converted.periodEnd, converted.trialEnd], ['active', START + 14 * DAY, START + 44 * DAY, START + 14 * DAY]);
  assert.equal(calls.length, 1);
});

test('a failed charge when the trial ends starts dunning', async () => {
  const { billing, at } = setup({ script: ['decline'] });
  await billing.subscribe('c1', 'basic', { trialDays: 7 });
  at(7 * DAY);
  const events = await billing.runBilling();
  assert.deepEqual(events, [{ type: 'payment_failed', customerId: 'c1', invoiceId: 'inv_1', at: START + 7 * DAY, attempt: 1, nextRetryAt: START + 8 * DAY }]);
  assert.equal(billing.getSubscription('c1').status, 'past_due');
});

// ------------------------------------------------------------------ renewals

test('renewals are anchored to the period end and are charged once', async () => {
  const { billing, calls, at } = setup();
  await billing.subscribe('c1', 'basic');
  at(PERIOD - 1);
  assert.deepEqual(await billing.runBilling(), []);
  at(PERIOD + 5 * 60 * 1000);
  const events = await billing.runBilling();
  assert.deepEqual(events, [{ type: 'renewed', customerId: 'c1', invoiceId: 'inv_2', at: START + PERIOD }]);
  const sub = billing.getSubscription('c1');
  assert.deepEqual([sub.periodStart, sub.periodEnd], [START + PERIOD, START + 2 * PERIOD]);
  assert.equal(calls.length, 2);
  assert.deepEqual(await billing.runBilling(), [], 'a second run for the same moment does nothing');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].idempotencyKey, 'inv_2:1');
});

test('concurrent runBilling calls cannot double-charge', async () => {
  const { billing, calls, at } = setup();
  await billing.subscribe('c1', 'basic');
  at(PERIOD);
  const results = await Promise.all([billing.runBilling(), billing.runBilling(), billing.runBilling()]);
  assert.equal(calls.length, 2);
  assert.deepEqual(results.map((r) => r.length).sort(), [0, 0, 1]);
});

test('after a long outage every missed period is invoiced in order', async () => {
  const { billing, calls, at } = setup();
  await billing.subscribe('c1', 'basic');
  at(3 * PERIOD + DAY);
  const events = await billing.runBilling();
  assert.deepEqual(events.map((e) => [e.type, e.at - START]), [['renewed', PERIOD], ['renewed', 2 * PERIOD], ['renewed', 3 * PERIOD]]);
  assert.equal(calls.length, 4);
  assert.equal(billing.getSubscription('c1').periodEnd, START + 4 * PERIOD);
  assert.deepEqual(billing.invoices('c1').map((i) => i.id), ['inv_1', 'inv_2', 'inv_3', 'inv_4']);
});

test('events from several customers come out in time order', async () => {
  const { billing, at } = setup({ plans: { fast: { priceCents: 100, periodMs: 10 * DAY }, slow: { priceCents: 200, periodMs: 25 * DAY } } });
  await billing.subscribe('slow-customer', 'slow');
  await billing.subscribe('fast-customer', 'fast');
  at(30 * DAY);
  const events = await billing.runBilling();
  assert.deepEqual(events.map((e) => [e.customerId, e.at - START]), [['fast-customer', 10 * DAY], ['fast-customer', 20 * DAY], ['slow-customer', 25 * DAY], ['fast-customer', 30 * DAY]]);
});

// ------------------------------------------------------------------ dunning

test('dunning: retries 1, 3 and 5 days after the due time, then cancels', async () => {
  const { billing, calls, at } = setup({ script: ['ok', 'decline', 'decline', 'decline', 'decline'] });
  await billing.subscribe('c1', 'basic');

  at(PERIOD + 4 * 3600 * 1000);
  let events = await billing.runBilling();
  assert.deepEqual(events, [{ type: 'payment_failed', customerId: 'c1', invoiceId: 'inv_2', at: START + PERIOD, attempt: 1, nextRetryAt: START + PERIOD + DAY }]);
  let sub = billing.getSubscription('c1');
  assert.deepEqual([sub.status, sub.failedAttempts, sub.nextRetryAt, sub.periodEnd], ['past_due', 1, START + PERIOD + DAY, START + PERIOD]);
  assert.equal(billing.invoices('c1')[1].status, 'open');

  at(PERIOD + DAY - 1);
  assert.deepEqual(await billing.runBilling(), []);
  at(PERIOD + DAY);
  events = await billing.runBilling();
  assert.deepEqual(events, [{ type: 'payment_failed', customerId: 'c1', invoiceId: 'inv_2', at: START + PERIOD + DAY, attempt: 2, nextRetryAt: START + PERIOD + 3 * DAY }]);

  at(PERIOD + 3 * DAY);
  events = await billing.runBilling();
  assert.deepEqual(events.map((e) => [e.type, e.attempt, e.nextRetryAt]), [['payment_failed', 3, START + PERIOD + 5 * DAY]]);

  at(PERIOD + 5 * DAY);
  events = await billing.runBilling();
  assert.deepEqual(events.map((e) => e.type), ['payment_failed', 'canceled']);
  assert.deepEqual([events[0].attempt, events[0].nextRetryAt, events[1].reason], [4, null, 'dunning_exhausted']);
  sub = billing.getSubscription('c1');
  assert.deepEqual([sub.status, sub.cancelReason, sub.canceledAt, sub.nextRetryAt], ['canceled', 'dunning_exhausted', START + PERIOD + 5 * DAY, null]);
  const invoice = billing.invoices('c1')[1];
  assert.deepEqual([invoice.status, invoice.attempts], ['uncollectible', 4]);
  assert.deepEqual(calls.slice(1).map((c) => c.idempotencyKey), ['inv_2:1', 'inv_2:2', 'inv_2:3', 'inv_2:4']);

  at(10 * PERIOD);
  assert.deepEqual(await billing.runBilling(), [], 'canceled subscriptions are never billed');
  assert.equal(calls.length, 5);
});

test('dunning: a retry that succeeds recovers the subscription without moving the billing anchor', async () => {
  const { billing, at } = setup({ script: ['ok', 'decline', 'decline', 'ok'] });
  await billing.subscribe('c1', 'basic');
  at(PERIOD);
  await billing.runBilling();
  at(PERIOD + 3 * DAY);
  const events = await billing.runBilling();
  assert.deepEqual(types(events), ['payment_failed', 'payment_recovered']);
  assert.equal(events.at(-1).at, START + PERIOD + 3 * DAY);
  const sub = billing.getSubscription('c1');
  assert.deepEqual([sub.status, sub.failedAttempts, sub.nextRetryAt, sub.periodStart, sub.periodEnd], ['active', 0, null, START + PERIOD, START + 2 * PERIOD]);
  const invoice = billing.invoices('c1')[1];
  assert.deepEqual([invoice.status, invoice.attempts, invoice.paidAt], ['paid', 3, START + PERIOD + 3 * DAY]);

  at(2 * PERIOD);
  assert.deepEqual(types(await billing.runBilling()), ['renewed']);
});

test('a thrown gateway error counts as a failed attempt', async () => {
  const { billing, at } = setup({ script: ['ok', 'throw'] });
  await billing.subscribe('c1', 'basic');
  at(PERIOD);
  const events = await billing.runBilling();
  assert.deepEqual(types(events), ['payment_failed']);
  assert.equal(billing.getSubscription('c1').status, 'past_due');
});

test('every charge uses a distinct idempotency key and a positive integer amount', async () => {
  const { billing, calls, at } = setup({ script: ['ok', 'decline', 'decline', 'ok', 'ok', 'decline'] });
  await billing.subscribe('a', 'basic');
  await billing.subscribe('b', 'pro', { trialDays: 3 });
  for (let day = 1; day <= 120; day++) { at(day * DAY); await billing.runBilling(); }
  await billing.changePlan('a', 'pro').catch(() => {});
  const keys = calls.map((c) => c.idempotencyKey);
  assert.equal(new Set(keys).size, keys.length, `duplicate keys: ${keys}`);
  for (const c of calls) assert.ok(Number.isInteger(c.amountCents) && c.amountCents > 0, `bad amount ${c.amountCents}`);
});

// ------------------------------------------------------------------ cancellation

test('cancel at period end: access continues, then the subscription ends without a charge', async () => {
  const { billing, calls, at } = setup();
  await billing.subscribe('c1', 'basic');
  at(10 * DAY);
  const sub = await billing.cancel('c1');
  assert.deepEqual([sub.status, sub.cancelAtPeriodEnd], ['active', true]);
  at(PERIOD - 1);
  assert.deepEqual(await billing.runBilling(), []);
  at(PERIOD);
  const events = await billing.runBilling();
  assert.deepEqual(events, [{ type: 'canceled', customerId: 'c1', invoiceId: null, at: START + PERIOD, reason: 'requested' }]);
  assert.equal(calls.length, 1, 'no renewal charge');
  const done = billing.getSubscription('c1');
  assert.deepEqual([done.status, done.canceledAt, done.cancelReason], ['canceled', START + PERIOD, 'requested']);
  await assert.rejects(billing.cancel('c1'), code('already_canceled'));
});

test('cancel immediately ends the subscription now', async () => {
  const { billing, calls, at } = setup();
  await billing.subscribe('c1', 'basic');
  at(5 * DAY);
  const sub = await billing.cancel('c1', { atPeriodEnd: false });
  assert.deepEqual([sub.status, sub.canceledAt, sub.cancelReason], ['canceled', START + 5 * DAY, 'requested']);
  at(5 * PERIOD);
  assert.deepEqual(await billing.runBilling(), []);
  assert.equal(calls.length, 1);
  await assert.rejects(billing.cancel('nobody'), code('no_subscription'));
});

test('cancelling during a trial at the end of the trial charges nothing', async () => {
  const { billing, calls, at } = setup();
  await billing.subscribe('c1', 'basic', { trialDays: 7 });
  await billing.cancel('c1');
  at(7 * DAY);
  assert.deepEqual(types(await billing.runBilling()), ['canceled']);
  assert.equal(calls.length, 0);
  assert.deepEqual(billing.invoices('c1'), []);
});

test('cancelling a past_due subscription ends it now and voids the open invoice', async () => {
  const { billing, at } = setup({ script: ['ok', 'decline'] });
  await billing.subscribe('c1', 'basic');
  at(PERIOD);
  await billing.runBilling();
  const sub = await billing.cancel('c1');
  assert.deepEqual([sub.status, sub.cancelReason], ['canceled', 'requested']);
  assert.equal(billing.invoices('c1')[1].status, 'void');
  at(PERIOD + 10 * DAY);
  assert.deepEqual(await billing.runBilling(), []);
});

test('a canceled customer can subscribe again', async () => {
  const { billing, at } = setup();
  await billing.subscribe('c1', 'basic');
  await billing.cancel('c1', { atPeriodEnd: false });
  at(2 * DAY);
  const sub = await billing.subscribe('c1', 'pro');
  assert.deepEqual([sub.status, sub.planId, sub.periodStart], ['active', 'pro', START + 2 * DAY]);
  assert.equal(sub.cancelAtPeriodEnd, false);
});

// ------------------------------------------------------------------ plan changes

test('upgrade mid-period: prorated credit and charge, charged immediately, new price at renewal', async () => {
  const { billing, calls, at } = setup();
  await billing.subscribe('c1', 'basic');
  at(15 * DAY);
  const sub = await billing.changePlan('c1', 'pro');
  assert.equal(sub.planId, 'pro');
  assert.equal(calls.length, 2);
  assert.equal(calls[1].amountCents, 1000);
  const inv = billing.invoices('c1')[1];
  assert.deepEqual(inv.lines, [{ description: 'Unused time on basic', amountCents: -500 }, { description: 'Remaining time on pro', amountCents: 1500 }]);
  assert.deepEqual([inv.totalCents, inv.status, inv.periodStart, inv.periodEnd], [1000, 'paid', START, START + PERIOD]);
  assert.deepEqual([sub.periodStart, sub.periodEnd], [START, START + PERIOD], 'the period does not change');
  at(PERIOD);
  await billing.runBilling();
  assert.equal(calls[2].amountCents, 3000);
});

test('proration rounds each line once, to the nearest cent', async () => {
  const { billing, calls, at } = setup();
  await billing.subscribe('c1', 'basic');
  at(20 * DAY); // one third of the period remains
  await billing.changePlan('c1', 'pro');
  const inv = billing.invoices('c1')[1];
  assert.deepEqual(inv.lines.map((l) => l.amountCents), [-333, 1000]);
  assert.equal(inv.totalCents, 667);
  assert.equal(calls[1].amountCents, 667);
});

test('upgrade at the very start and very end of a period', async () => {
  const start = setup();
  await start.billing.subscribe('c1', 'basic');
  await start.billing.changePlan('c1', 'pro');
  assert.deepEqual(start.billing.invoices('c1')[1].lines.map((l) => l.amountCents), [-1000, 3000]);
  const end = setup();
  await end.billing.subscribe('c1', 'basic');
  end.at(PERIOD);
  await end.billing.changePlan('c1', 'pro');
  assert.deepEqual(end.billing.invoices('c1')[1].lines.map((l) => l.amountCents), [0, 0]);
  assert.equal(end.calls.length, 1, 'a zero total never reaches the gateway');
});

test('downgrade: no charge, the difference becomes account credit that pays the next invoice', async () => {
  const { billing, calls, at } = setup();
  await billing.subscribe('c1', 'pro');
  at(15 * DAY);
  const sub = await billing.changePlan('c1', 'basic');
  assert.equal(calls.length, 1, 'no refund and no charge');
  assert.equal(sub.creditCents, 1000);
  const inv = billing.invoices('c1')[1];
  assert.deepEqual([inv.lines.map((l) => l.amountCents), inv.totalCents, inv.status, inv.attempts], [[-1500, 500], -1000, 'paid', 0]);

  at(PERIOD);
  const events = await billing.runBilling();
  assert.deepEqual(types(events), ['renewed']);
  assert.equal(calls.length, 1, 'the renewal is fully covered by credit: basic costs 1000');
  const renewal = billing.invoices('c1')[2];
  assert.deepEqual([renewal.lines, renewal.totalCents, renewal.status], [[{ description: 'basic subscription', amountCents: 1000 }, { description: 'Account credit', amountCents: -1000 }], 0, 'paid']);
  assert.equal(billing.getSubscription('c1').creditCents, 0);
});

test('partial account credit reduces the next charge', async () => {
  const { billing, calls, at } = setup();
  await billing.subscribe('c1', 'pro');
  at(10 * DAY); // two thirds remain
  await billing.changePlan('c1', 'basic'); // credit 2000, charge 667 -> -1333
  assert.equal(billing.getSubscription('c1').creditCents, 1333);
  at(PERIOD);
  await billing.runBilling();
  assert.equal(calls.length, 1, 'credit of 1333 covers the 1000 renewal entirely');
  assert.equal(billing.getSubscription('c1').creditCents, 333);
  at(2 * PERIOD);
  await billing.runBilling();
  assert.equal(calls.at(-1).amountCents, 667);
  assert.equal(billing.getSubscription('c1').creditCents, 0);
});

test('a declined upgrade changes nothing', async () => {
  const { billing, at } = setup({ script: ['ok', 'decline'] });
  await billing.subscribe('c1', 'basic');
  at(15 * DAY);
  await assert.rejects(billing.changePlan('c1', 'pro'), code('payment_failed'));
  assert.equal(billing.getSubscription('c1').planId, 'basic');
  assert.equal(billing.invoices('c1')[1].status, 'void');
});

test('changing plans during a trial is free and immediate', async () => {
  const { billing, calls } = setup();
  await billing.subscribe('c1', 'basic', { trialDays: 14 });
  const sub = await billing.changePlan('c1', 'pro');
  assert.deepEqual([sub.planId, sub.status], ['pro', 'trialing']);
  assert.equal(calls.length, 0);
  assert.deepEqual(billing.invoices('c1'), []);
});

test('plan change validation', async () => {
  const { billing, at } = setup({ script: ['ok', 'decline'] });
  await assert.rejects(billing.changePlan('ghost', 'pro'), code('no_subscription'));
  await billing.subscribe('c1', 'basic');
  await assert.rejects(billing.changePlan('c1', 'basic'), code('same_plan'));
  await assert.rejects(billing.changePlan('c1', 'gold'), code('unknown_plan'));
  at(PERIOD);
  await billing.runBilling();
  assert.equal(billing.getSubscription('c1').status, 'past_due');
  await assert.rejects(billing.changePlan('c1', 'pro'), code('invalid_state'));
  await billing.cancel('c1', { atPeriodEnd: false });
  await assert.rejects(billing.changePlan('c1', 'pro'), code('no_subscription'));
});

// ------------------------------------------------------------------ reads

test('reads return copies, not live objects', async () => {
  const { billing } = setup();
  await billing.subscribe('c1', 'basic');
  billing.getSubscription('c1').status = 'hacked';
  billing.invoices('c1')[0].totalCents = 0;
  billing.invoices('c1')[0].lines.push({ description: 'free money', amountCents: -1000 });
  assert.equal(billing.getSubscription('c1').status, 'active');
  assert.equal(billing.invoices('c1')[0].totalCents, 1000);
  assert.equal(billing.invoices('c1')[0].lines.length, 1);
});

test('customers are independent', async () => {
  const { billing, calls, at } = setup({ script: ['ok', 'ok', 'ok', 'decline'] });
  await billing.subscribe('good', 'basic');
  await billing.subscribe('bad', 'basic');
  at(PERIOD);
  const events = await billing.runBilling();
  assert.deepEqual(events.map((e) => [e.customerId, e.type]), [['good', 'renewed'], ['bad', 'payment_failed']]);
  assert.deepEqual([billing.getSubscription('good').status, billing.getSubscription('bad').status], ['active', 'past_due']);
  assert.equal(calls.length, 4);
});
