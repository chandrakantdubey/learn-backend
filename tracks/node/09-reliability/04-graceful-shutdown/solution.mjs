export function createShutdown(server, { timeoutMs = 10_000, onClose = async () => {} } = {}) {
  let shuttingDown = false;
  let promise;

  async function sequence() {
    shuttingDown = true;
    let forced = false;
    let timer;

    const closed = new Promise((resolve) => server.close(() => resolve('closed')));
    server.closeIdleConnections();
    const deadline = new Promise((resolve) => {
      timer = setTimeout(() => resolve('timeout'), timeoutMs);
    });

    const outcome = await Promise.race([closed, deadline]);
    clearTimeout(timer);
    if (outcome === 'timeout') {
      forced = true;
      server.closeAllConnections();
    }

    const result = { forced };
    try {
      await onClose();
    } catch (error) {
      result.error = error;
    }
    return result;
  }

  return {
    run() {
      promise ??= sequence();
      return promise;
    },
    get isShuttingDown() {
      return shuttingDown;
    },
  };
}
