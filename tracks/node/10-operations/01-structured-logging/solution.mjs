const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function serializeError(err, seen) {
  const out = { type: err.name, message: err.message, stack: err.stack };
  if (err.cause !== undefined) out.cause = err.cause instanceof Error ? serializeError(err.cause, seen) : sanitize(err.cause, new Set(), seen);
  return out;
}

function sanitize(value, redactSet, seen) {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Error) return serializeError(value, seen);
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  let out;
  if (Array.isArray(value)) {
    out = value.map((v) => sanitize(v, redactSet, seen));
  } else {
    out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = redactSet.has(k.toLowerCase()) ? '[REDACTED]' : sanitize(v, redactSet, seen);
    }
  }
  seen.delete(value);
  return out;
}

export function createLogger(options) {
  const { write, now = () => new Date(), level = 'info', base = {}, redact = ['password', 'token', 'authorization', 'secret', 'cookie'] } = options;
  const threshold = LEVELS[level] ?? LEVELS.info;
  const redactSet = new Set(redact.map((k) => k.toLowerCase()));

  function log(lvl, msg, fields = {}) {
    if (LEVELS[lvl] < threshold) return;
    try {
      const context = sanitize({ ...base, ...fields }, redactSet, new Set());
      delete context.level;
      delete context.time;
      delete context.msg;
      write(JSON.stringify({ level: lvl, time: now().toISOString(), msg: String(msg), ...context }));
    } catch {
      try {
        write(JSON.stringify({ level: 'error', time: new Date().toISOString(), msg: 'log serialization failed' }));
      } catch { /* logging must never throw */ }
    }
  }

  return {
    debug: (msg, fields) => log('debug', msg, fields),
    info: (msg, fields) => log('info', msg, fields),
    warn: (msg, fields) => log('warn', msg, fields),
    error: (msg, fields) => log('error', msg, fields),
    child: (bindings) => createLogger({ ...options, base: { ...base, ...bindings } }),
  };
}
