import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { createCheckout } = await load(import.meta.url);

function world({ failReserve, failCharge, failMail, failRelease } = {}) {
  const log = [];
  const reserved = new Map();
  const deps = {
    ids: { next: () => 'ord_1' },
    clock: { now: () => '2024-01-01T00:00:00.000Z' },
    inventory: {
      async reserve(orderId, items) {
        log.push('reserve');
        await Promise.resolve();
        if (failReserve) throw new Error('out of stock');
        reserved.set('res_1', items);
        return 'res_1';
      },
      async release(id) {
        log.push('release');
        if (failRelease) throw new Error('release failed');
        reserved.delete(id);
      },
    },
    payments: {
      charges: [],
      async charge(req) {
        log.push('charge');
        await Promise.resolve();
        if (failCharge) throw Object.assign(new Error('card declined'), { code: 'card_declined' });
        this.charges.push(req);
      },
    },
    mailer: {
      sent: [],
      async send(msg) {
        log.push('mail');
        if (failMail) throw new Error('smtp down');
        this.sent.push(msg);
      },
    },
    errors: [],
  };
  deps.onError = (e) => deps.errors.push(e.message);
  return { deps, log, reserved };
}

const order = { items: [{ sku: 'a', qty: 2 }], amountCents: 2500, paymentToken: 'tok_1', email: 'ann@example.com' };

test('happy path runs the steps in order and returns the receipt', async () => {
  const { deps, log, reserved } = world();
  const result = await createCheckout(deps).checkout(order);
  assert.deepEqual(result, { orderId: 'ord_1', status: 'paid', paidAt: '2024-01-01T00:00:00.000Z' });
  assert.deepEqual(log, ['reserve', 'charge', 'mail']);
  assert.equal(reserved.size, 1);
  assert.deepEqual(deps.mailer.sent, [{ to: 'ann@example.com', orderId: 'ord_1' }]);
});

test('the order id is the payment idempotency key', async () => {
  const { deps } = world();
  await createCheckout(deps).checkout(order);
  assert.deepEqual(deps.payments.charges, [{ amountCents: 2500, token: 'tok_1', idempotencyKey: 'ord_1' }]);
});

test('reservation failure: rethrows, never charges, nothing to release', async () => {
  const { deps, log } = world({ failReserve: true });
  await assert.rejects(createCheckout(deps).checkout(order), /out of stock/);
  assert.deepEqual(log, ['reserve']);
});

test('payment failure releases the reservation and rethrows the original error', async () => {
  const { deps, log, reserved } = world({ failCharge: true });
  await assert.rejects(createCheckout(deps).checkout(order), (e) => e.code === 'card_declined');
  assert.deepEqual(log, ['reserve', 'charge', 'release']);
  assert.equal(reserved.size, 0, 'stock must be returned');
  assert.deepEqual(deps.mailer.sent, []);
});

test('a failing release is reported but the payment error still wins', async () => {
  const { deps } = world({ failCharge: true, failRelease: true });
  await assert.rejects(createCheckout(deps).checkout(order), /card declined/);
  assert.deepEqual(deps.errors, ['release failed']);
});

test('a failing receipt email does not fail the checkout', async () => {
  const { deps, reserved } = world({ failMail: true });
  const result = await createCheckout(deps).checkout(order);
  assert.equal(result.status, 'paid');
  assert.deepEqual(deps.errors, ['smtp down']);
  assert.equal(reserved.size, 1, 'reservation stays: the sale happened');
});

test('onError is optional', async () => {
  const { deps } = world({ failMail: true });
  delete deps.onError;
  await createCheckout(deps).checkout(order);
});
