export class CircuitOpenError extends Error {
  constructor() {
    super('Circuit is open');
    this.name = 'CircuitOpenError';
    this.code = 'CIRCUIT_OPEN';
  }
}

export function createBreaker({ failureThreshold = 5, resetMs = 30_000, halfOpenMax = 1, isFailure = () => true, now = Date.now } = {}) {
  return {
    async call(fn) {
      throw new Error('TODO: implement call');
    },
    get state() {
      throw new Error('TODO: implement state');
    },
  };
}
