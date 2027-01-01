export class BillingError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = 'BillingError';
    this.code = code;
  }
}

const DAY = 24 * 60 * 60 * 1000;
const RETRY_OFFSETS = [1 * DAY, 3 * DAY, 5 * DAY];
const MAX_ATTEMPTS = RETRY_OFFSETS.length + 1;

export function createBilling({ plans, gateway, now = Date.now }) {
  const subs = new Map(); // customerId -> subscription
  const credit = new Map(); // customerId -> cents
  const invoicesByCustomer = new Map();
  let invoiceSeq = 0;
  let queue = Promise.resolve();

  const serialize = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };

  const plan = (id) => {
    if (!Object.hasOwn(plans, id)) throw new BillingError('unknown_plan', `unknown plan ${id}`);
    return plans[id];
  };

  function newInvoice(customerId, lines, periodStart, periodEnd, createdAt) {
    const invoice = {
      id: `inv_${++invoiceSeq}`, customerId, status: 'open', lines, totalCents: lines.reduce((n, l) => n + l.amountCents, 0),
      attempts: 0, periodStart, periodEnd, createdAt, paidAt: null,
    };
    if (!invoicesByCustomer.has(customerId)) invoicesByCustomer.set(customerId, []);
    invoicesByCustomer.get(customerId).push(invoice);
    return invoice;
  }

  function periodInvoice(customerId, planId, periodStart, at) {
    const p = plan(planId);
    const lines = [{ description: `${planId} subscription`, amountCents: p.priceCents }];
    const available = credit.get(customerId) ?? 0;
    const applied = Math.min(available, p.priceCents);
    if (applied > 0) {
      lines.push({ description: 'Account credit', amountCents: -applied });
      credit.set(customerId, available - applied);
    }
    return newInvoice(customerId, lines, periodStart, periodStart + p.periodMs, at);
  }

  // Returns { ok, reason }. A zero total is paid without touching the gateway.
  async function charge(invoice, at) {
    if (invoice.totalCents <= 0) {
      invoice.status = 'paid';
      invoice.paidAt = at;
      return { ok: true };
    }
    invoice.attempts++;
    let result;
    try {
      result = await gateway.charge({
        customerId: invoice.customerId, amountCents: invoice.totalCents,
        idempotencyKey: `${invoice.id}:${invoice.attempts}`, description: `Invoice ${invoice.id}`,
      });
    } catch {
      result = { ok: false, reason: 'gateway_error' };
    }
    if (result?.ok) {
      invoice.status = 'paid';
      invoice.paidAt = at;
      return { ok: true };
    }
    return { ok: false, reason: result?.reason ?? 'declined' };
  }

  const cancelNow = (sub, at, reason) => {
    sub.status = 'canceled';
    sub.canceledAt = at;
    sub.cancelReason = reason;
    sub.nextRetryAt = null;
  };

  const dueTime = (sub) => {
    if (sub.status === 'trialing') return sub.trialEnd;
    if (sub.status === 'active') return sub.periodEnd;
    if (sub.status === 'past_due') return sub.nextRetryAt;
    return null;
  };

  async function startPeriod(sub, at, events) {
    // trial end or period end: invoice the next period and charge it
    if (sub.cancelAtPeriodEnd) {
      cancelNow(sub, at, 'requested');
      events.push({ type: 'canceled', customerId: sub.customerId, invoiceId: null, at, reason: 'requested' });
      return;
    }
    const wasTrial = sub.status === 'trialing';
    const invoice = periodInvoice(sub.customerId, sub.planId, at, at);
    const result = await charge(invoice, at);
    if (result.ok) {
      sub.status = 'active';
      sub.periodStart = invoice.periodStart;
      sub.periodEnd = invoice.periodEnd;
      sub.failedAttempts = 0;
      events.push({ type: wasTrial ? 'trial_converted' : 'renewed', customerId: sub.customerId, invoiceId: invoice.id, at });
      return;
    }
    sub.status = 'past_due';
    sub.failedAttempts = 1;
    sub.dueAt = at;
    sub.openInvoice = invoice;
    sub.nextRetryAt = at + RETRY_OFFSETS[0];
    events.push({ type: 'payment_failed', customerId: sub.customerId, invoiceId: invoice.id, at, attempt: 1, nextRetryAt: sub.nextRetryAt });
  }

  async function retry(sub, at, events) {
    const invoice = sub.openInvoice;
    const result = await charge(invoice, at);
    if (result.ok) {
      sub.status = 'active';
      sub.periodStart = invoice.periodStart;
      sub.periodEnd = invoice.periodEnd;
      sub.failedAttempts = 0;
      sub.nextRetryAt = null;
      sub.openInvoice = null;
      events.push({ type: 'payment_recovered', customerId: sub.customerId, invoiceId: invoice.id, at });
      return;
    }
    sub.failedAttempts++;
    if (sub.failedAttempts >= MAX_ATTEMPTS) {
      events.push({ type: 'payment_failed', customerId: sub.customerId, invoiceId: invoice.id, at, attempt: sub.failedAttempts, nextRetryAt: null });
      invoice.status = 'uncollectible';
      cancelNow(sub, at, 'dunning_exhausted');
      events.push({ type: 'canceled', customerId: sub.customerId, invoiceId: invoice.id, at, reason: 'dunning_exhausted' });
      return;
    }
    sub.nextRetryAt = sub.dueAt + RETRY_OFFSETS[sub.failedAttempts - 1];
    events.push({ type: 'payment_failed', customerId: sub.customerId, invoiceId: invoice.id, at, attempt: sub.failedAttempts, nextRetryAt: sub.nextRetryAt });
  }

  const publicSub = (sub) => ({
    customerId: sub.customerId, planId: sub.planId, status: sub.status, periodStart: sub.periodStart, periodEnd: sub.periodEnd,
    trialEnd: sub.trialEnd, cancelAtPeriodEnd: sub.cancelAtPeriodEnd, creditCents: credit.get(sub.customerId) ?? 0,
    failedAttempts: sub.failedAttempts, nextRetryAt: sub.nextRetryAt, canceledAt: sub.canceledAt, cancelReason: sub.cancelReason,
  });

  return {
    subscribe: (customerId, planId, { trialDays = 0 } = {}) => serialize(async () => {
      const p = plan(planId);
      const existing = subs.get(customerId);
      if (existing && existing.status !== 'canceled') throw new BillingError('already_subscribed');
      const at = now();
      const sub = {
        customerId, planId, status: 'active', periodStart: at, periodEnd: at + p.periodMs, trialEnd: null, cancelAtPeriodEnd: false,
        failedAttempts: 0, nextRetryAt: null, canceledAt: null, cancelReason: null, dueAt: null, openInvoice: null,
      };
      if (trialDays > 0) {
        sub.status = 'trialing';
        sub.trialEnd = at + trialDays * DAY;
        sub.periodEnd = sub.trialEnd;
      } else {
        const invoice = periodInvoice(customerId, planId, at, at);
        const result = await charge(invoice, at);
        if (!result.ok) {
          invoice.status = 'void';
          throw new BillingError('payment_failed', `payment failed: ${result.reason}`);
        }
      }
      subs.set(customerId, sub);
      return publicSub(sub);
    }),

    runBilling: () => serialize(async () => {
      const events = [];
      for (let guard = 0; guard < 10_000; guard++) {
        const current = now();
        let next = null;
        for (const sub of subs.values()) {
          const due = dueTime(sub);
          if (due !== null && due <= current && (next === null || due < dueTime(next))) next = sub;
        }
        if (!next) break;
        const at = dueTime(next);
        if (next.status === 'past_due') await retry(next, at, events);
        else await startPeriod(next, at, events);
      }
      return events;
    }),

    changePlan: (customerId, newPlanId) => serialize(async () => {
      const sub = subs.get(customerId);
      if (!sub || sub.status === 'canceled') throw new BillingError('no_subscription');
      if (!['active', 'trialing'].includes(sub.status)) throw new BillingError('invalid_state', `cannot change plan while ${sub.status}`);
      const next = plan(newPlanId);
      if (newPlanId === sub.planId) throw new BillingError('same_plan');
      if (sub.status === 'trialing') { sub.planId = newPlanId; return publicSub(sub); }
      const at = now();
      const old = plan(sub.planId);
      const fraction = Math.min(1, Math.max(0, (sub.periodEnd - at) / (sub.periodEnd - sub.periodStart)));
      const creditCents = Math.round(old.priceCents * fraction);
      const chargeCents = Math.round(next.priceCents * fraction);
      const invoice = newInvoice(customerId, [
        { description: `Unused time on ${sub.planId}`, amountCents: 0 - creditCents },
        { description: `Remaining time on ${newPlanId}`, amountCents: chargeCents },
      ], sub.periodStart, sub.periodEnd, at);
      const result = await charge(invoice, at);
      if (!result.ok) {
        invoice.status = 'void';
        throw new BillingError('payment_failed', `payment failed: ${result.reason}`);
      }
      if (invoice.totalCents < 0) credit.set(customerId, (credit.get(customerId) ?? 0) - invoice.totalCents);
      sub.planId = newPlanId;
      return publicSub(sub);
    }),

    cancel: (customerId, { atPeriodEnd = true } = {}) => serialize(async () => {
      const sub = subs.get(customerId);
      if (!sub) throw new BillingError('no_subscription');
      if (sub.status === 'canceled') throw new BillingError('already_canceled');
      if (atPeriodEnd && sub.status !== 'past_due') {
        sub.cancelAtPeriodEnd = true;
      } else {
        if (sub.openInvoice) { sub.openInvoice.status = 'void'; sub.openInvoice = null; }
        cancelNow(sub, now(), 'requested');
      }
      return publicSub(sub);
    }),

    getSubscription(customerId) {
      const sub = subs.get(customerId);
      return sub ? publicSub(sub) : undefined;
    },

    invoices(customerId) {
      return (invoicesByCustomer.get(customerId) ?? []).map((i) => ({ ...i, lines: i.lines.map((l) => ({ ...l })) }));
    },
  };
}
