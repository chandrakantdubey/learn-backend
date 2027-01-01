export async function retry(fn, options = {}) {
  const {
    retries = 3,
    baseMs = 100,
    factor = 2,
    maxMs = 10_000,
    jitter = false,
    shouldRetry = () => true,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    random = Math.random,
  } = options;

  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= retries || !shouldRetry(err, attempt)) throw err;
      let wait = Math.min(maxMs, baseMs * factor ** attempt);
      if (jitter) wait = random() * wait;
      await sleep(wait);
    }
  }
}
