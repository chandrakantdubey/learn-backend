export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function withDeadline(run, ms) {
  const signal = AbortSignal.timeout(ms);
  const aborted = new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  });
  return Promise.race([Promise.resolve().then(() => run(signal)), aborted]);
}

export async function firstSuccess(runs) {
  const controller = new AbortController();
  try {
    return await Promise.any(runs.map((run) => run(controller.signal)));
  } finally {
    controller.abort(new Error('another attempt won'));
  }
}
