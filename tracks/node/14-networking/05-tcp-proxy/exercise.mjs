import net from 'node:net';

// createProxy({ target: { host, port }, host = '127.0.0.1', port = 0 })
// returns { listen(), close(), stats() }. See README.md for the full contract.
export function createProxy({ target, host = '127.0.0.1', port = 0 } = {}) {
  return {
    /** Starts listening. Resolves with the bound port. */
    async listen() {
      throw new Error('TODO: implement listen');
    },
    /** Returns { active, total, bytesUp, bytesDown }. */
    stats() {
      throw new Error('TODO: implement stats');
    },
    /** Stops listening, destroys every open connection, resolves when all are closed. */
    async close() {
      throw new Error('TODO: implement close');
    },
  };
}
