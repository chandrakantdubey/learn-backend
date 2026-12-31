export function createShutdown(server, { timeoutMs = 10_000, onClose = async () => {} } = {}) {
  return {
    run() {
      throw new Error('TODO: implement run');
    },
    get isShuttingDown() {
      throw new Error('TODO: implement isShuttingDown');
    },
  };
}
