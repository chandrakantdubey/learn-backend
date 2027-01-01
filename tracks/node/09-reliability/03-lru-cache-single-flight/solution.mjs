export function createCache({ max, ttlMs, now = Date.now }) {
  const entries = new Map(); // key -> { value, expiresAt }; iteration order = recency (oldest first)
  const inflight = new Map(); // key -> { promise, generation }
  let generation = 0;

  const live = (entry) => entry && entry.expiresAt > now();

  function purge() {
    for (const [key, entry] of entries) if (!live(entry)) entries.delete(key);
  }

  function set(key, value, ttlOverrideMs) {
    entries.delete(key);
    purge();
    while (entries.size >= max) entries.delete(entries.keys().next().value);
    entries.set(key, { value, expiresAt: now() + (ttlOverrideMs ?? ttlMs) });
  }

  function get(key) {
    const entry = entries.get(key);
    if (!live(entry)) {
      entries.delete(key);
      return undefined;
    }
    entries.delete(key);
    entries.set(key, entry);
    return entry.value;
  }

  return {
    set,
    get,
    has(key) {
      return live(entries.get(key)) === true;
    },
    delete(key) {
      generation++;
      inflight.delete(key);
      return entries.delete(key);
    },
    clear() {
      generation++;
      inflight.clear();
      entries.clear();
    },
    getOrLoad(key, loader, ttlOverrideMs) {
      const hit = entries.get(key);
      if (live(hit)) return Promise.resolve(get(key));
      if (inflight.has(key)) return inflight.get(key).promise;
      const startedIn = generation;
      const promise = (async () => loader())().then(
        (value) => {
          if (inflight.get(key)?.promise === promise) inflight.delete(key);
          if (generation === startedIn) set(key, value, ttlOverrideMs);
          return value;
        },
        (err) => {
          if (inflight.get(key)?.promise === promise) inflight.delete(key);
          throw err;
        },
      );
      inflight.set(key, { promise });
      return promise;
    },
    get size() {
      purge();
      return entries.size;
    },
  };
}
