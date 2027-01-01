export function percentile(sortedValues, p) {
  if (sortedValues.length === 0) return undefined;
  const rank = Math.max(1, Math.ceil((p / 100) * sortedValues.length));
  return sortedValues[Math.min(rank, sortedValues.length) - 1];
}

export function createHistogram({ base = 1.1 } = {}) {
  const counts = new Map();
  let total = 0;
  const logBase = Math.log(base);
  return {
    record(value) {
      const index = Math.max(0, Math.ceil(Math.log(value) / logBase));
      counts.set(index, (counts.get(index) ?? 0) + 1);
      total++;
    },
    percentile(p) {
      if (total === 0) return undefined;
      const rank = Math.max(1, Math.ceil((p / 100) * total));
      let seen = 0;
      for (const index of [...counts.keys()].sort((a, b) => a - b)) {
        seen += counts.get(index);
        if (seen >= rank) return base ** index;
      }
      return undefined;
    },
    merge(other) {
      for (const [index, n] of Object.entries(other.buckets)) {
        counts.set(Number(index), (counts.get(Number(index)) ?? 0) + n);
        total += n;
      }
    },
    get count() { return total; },
    get buckets() { return Object.fromEntries(counts); },
  };
}

export function correctOmission(samples, expectedIntervalMs) {
  const out = [];
  for (const s of samples) {
    out.push(s);
    if (s > expectedIntervalMs) {
      for (let v = s - expectedIntervalMs; v >= expectedIntervalMs; v -= expectedIntervalMs) out.push(v);
    }
  }
  return out;
}
