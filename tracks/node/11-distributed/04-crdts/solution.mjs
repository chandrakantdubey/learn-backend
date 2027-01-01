export function createGCounter(id) {
  const counts = {};
  return {
    increment(n = 1) { counts[id] = (counts[id] ?? 0) + n; },
    get value() { return Object.values(counts).reduce((a, b) => a + b, 0); },
    get state() { return { ...counts }; },
    merge(other) {
      for (const [k, n] of Object.entries(other.state)) counts[k] = Math.max(counts[k] ?? 0, n);
    },
  };
}

export function createPNCounter(id) {
  const p = createGCounter(id);
  const n = createGCounter(id);
  return {
    increment(by = 1) { p.increment(by); },
    decrement(by = 1) { n.increment(by); },
    get value() { return p.value - n.value; },
    get pos() { return p; },
    get neg() { return n; },
    merge(other) {
      p.merge(other.pos);
      n.merge(other.neg);
    },
  };
}

export function createLWWRegister(id, now = Date.now) {
  let entry = { value: undefined, timestamp: -Infinity, replica: '' };
  const wins = (a, b) => a.timestamp > b.timestamp || (a.timestamp === b.timestamp && a.replica > b.replica);
  return {
    set(value) { entry = { value, timestamp: now(), replica: id }; },
    get value() { return entry.value; },
    get entry() { return { ...entry }; },
    merge(other) {
      const theirs = other.entry;
      if (wins(theirs, entry)) entry = theirs;
    },
  };
}

export function createORSet(id) {
  let counter = 0;
  const adds = new Map();
  const removed = new Set();
  const live = (item) => [...(adds.get(item) ?? [])].some((t) => !removed.has(t));
  return {
    add(item) {
      if (!adds.has(item)) adds.set(item, new Set());
      adds.get(item).add(`${id}:${++counter}`);
    },
    remove(item) {
      for (const t of adds.get(item) ?? []) removed.add(t);
    },
    has: live,
    get values() { return [...adds.keys()].filter(live); },
    get adds() { return adds; },
    get removed() { return removed; },
    merge(other) {
      for (const [item, tags] of other.adds) {
        if (!adds.has(item)) adds.set(item, new Set());
        for (const t of tags) adds.get(item).add(t);
      }
      for (const t of other.removed) removed.add(t);
    },
  };
}
