export function createQueue({
  handler,
  concurrency = 1,
  maxAttempts = 3,
  backoffMs = (attempt) => 100 * 2 ** (attempt - 1),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  maxPending = Infinity,
}) {
  return {
    deadLetters: [],
    add(payload) { throw new Error('TODO: add'); },
    drain() { throw new Error('TODO: drain'); },
    stats() { throw new Error('TODO: stats'); },
  };
}
