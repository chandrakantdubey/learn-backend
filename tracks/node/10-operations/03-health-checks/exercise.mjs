export function createHealth({ checks, timeoutMs = 1000, cacheMs = 0, now = Date.now, onError = () => {} }) {
  return {
    liveness() { throw new Error('TODO: liveness'); },
    async readiness() { throw new Error('TODO: readiness'); },
    setShuttingDown() { throw new Error('TODO: setShuttingDown'); },
  };
}
