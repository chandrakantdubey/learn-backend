export class CircuitOpenError extends Error {
  constructor() {
    super('Circuit is open');
    this.name = 'CircuitOpenError';
    this.code = 'CIRCUIT_OPEN';
  }
}

export function createBreaker({ failureThreshold = 5, resetMs = 30_000, halfOpenMax = 1, isFailure = () => true, now = Date.now } = {}) {
  let failures = 0;
  let openedAt = null; // null while closed
  let trialsInFlight = 0;

  const currentState = () => {
    if (openedAt === null) return 'closed';
    return now() - openedAt >= resetMs ? 'half_open' : 'open';
  };

  const open = () => {
    openedAt = now();
    failures = 0;
  };

  return {
    async call(fn) {
      const state = currentState();
      if (state === 'open') throw new CircuitOpenError();
      const isTrial = state === 'half_open';
      if (isTrial) {
        if (trialsInFlight >= halfOpenMax) throw new CircuitOpenError();
        trialsInFlight++;
      }
      try {
        const result = await fn();
        if (isTrial) openedAt = null;
        failures = 0;
        return result;
      } catch (err) {
        if (isFailure(err)) {
          if (isTrial) open();
          else if (++failures >= failureThreshold) open();
        } else {
          if (isTrial) openedAt = null;
          failures = 0;
        }
        throw err;
      } finally {
        if (isTrial) trialsInFlight--;
      }
    },
    get state() {
      return currentState();
    },
  };
}
