export function createQueue({
  handler,
  concurrency = 1,
  maxAttempts = 3,
  backoffMs = (attempt) => 100 * 2 ** (attempt - 1),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  maxPending = Infinity,
}) {
  const pending = [];
  const deadLetters = [];
  let running = 0;
  let waiting = 0;
  let completed = 0;
  let nextId = 1;
  let idleWaiters = [];

  const isIdle = () => pending.length === 0 && running === 0 && waiting === 0;
  const notifyIfIdle = () => {
    if (isIdle()) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  };

  function pump() {
    while (running < concurrency && pending.length > 0) {
      const job = pending.shift();
      running++;
      run(job);
    }
  }

  async function run(job) {
    job.attempt++;
    try {
      await handler(job.payload, { attempt: job.attempt, id: job.id });
      completed++;
    } catch (error) {
      if (job.attempt < maxAttempts) {
        waiting++;
        running--;
        pump();
        await sleep(backoffMs(job.attempt));
        waiting--;
        pending.push(job);
        pump();
        notifyIfIdle();
        return;
      }
      deadLetters.push({ id: job.id, payload: job.payload, error, attempts: job.attempt });
    }
    running--;
    pump();
    notifyIfIdle();
  }

  return {
    deadLetters,
    add(payload) {
      if (pending.length >= maxPending) throw Object.assign(new Error('queue is full'), { code: 'QUEUE_FULL' });
      const id = nextId++;
      pending.push({ id, payload, attempt: 0 });
      queueMicrotask(pump);
      return id;
    },
    drain() {
      if (isIdle()) return Promise.resolve();
      return new Promise((resolve) => idleWaiters.push(resolve));
    },
    stats() {
      return { pending: pending.length, running, waiting, completed, dead: deadLetters.length };
    },
  };
}
