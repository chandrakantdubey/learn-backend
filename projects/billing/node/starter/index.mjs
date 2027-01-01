export class BillingError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = 'BillingError';
    this.code = code;
  }
}

export const DAY = 24 * 60 * 60 * 1000;

export function createBilling({ plans, gateway, now = Date.now }) {
  return {
    async subscribe(customerId, planId, options = {}) { throw new Error('TODO: subscribe'); },
    async runBilling() { throw new Error('TODO: runBilling'); },
    async changePlan(customerId, newPlanId) { throw new Error('TODO: changePlan'); },
    async cancel(customerId, options = {}) { throw new Error('TODO: cancel'); },
    getSubscription(customerId) { throw new Error('TODO: getSubscription'); },
    invoices(customerId) { throw new Error('TODO: invoices'); },
  };
}
