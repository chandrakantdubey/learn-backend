export function createHealth({ checks, timeoutMs = 1000, cacheMs = 0, now = Date.now, onError = () => {} }) {
  let shuttingDown = false;
  let cached = null; // { at, result }
  let running = null;

  async function runOne(name, spec) {
    const started = now();
    let timer;
    try {
      await Promise.race([
        (async () => spec.check())(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Object.assign(new Error(`${name} timed out after ${timeoutMs}ms`), { name: 'TimeoutError' })), timeoutMs);
        }),
      ]);
      return [name, { status: 'up', ms: Math.round(now() - started) }, spec.critical !== false];
    } catch (err) {
      try { onError(name, err); } catch { /* reporting must not break probes */ }
      return [name, { status: 'down', ms: Math.round(now() - started), reason: err?.name === 'TimeoutError' ? 'timeout' : 'error' }, spec.critical !== false];
    } finally {
      clearTimeout(timer);
    }
  }

  async function execute() {
    const results = await Promise.all(Object.entries(checks).map(([name, spec]) => runOne(name, spec)));
    const out = {};
    let critical = false;
    let degraded = false;
    for (const [name, result, isCritical] of results) {
      out[name] = result;
      if (result.status === 'down') (isCritical ? (critical = true) : (degraded = true));
    }
    if (critical) return { status: 503, body: { status: 'unavailable', checks: out } };
    return { status: 200, body: { status: degraded ? 'degraded' : 'ok', checks: out } };
  }

  return {
    liveness: () => ({ status: 200, body: { status: 'ok' } }),
    async readiness() {
      if (shuttingDown) return { status: 503, body: { status: 'shutting_down' } };
      if (cacheMs > 0 && cached && now() - cached.at < cacheMs) return cached.result;
      if (running) return running;
      running = execute().then((result) => {
        if (cacheMs > 0) cached = { at: now(), result };
        return result;
      }).finally(() => { running = null; });
      return running;
    },
    setShuttingDown() {
      shuttingDown = true;
    },
  };
}
