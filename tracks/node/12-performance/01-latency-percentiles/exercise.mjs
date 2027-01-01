export function percentile(sortedValues, p) {
  throw new Error('TODO: percentile');
}

export function createHistogram({ base = 1.1 } = {}) {
  return {
    record(value) { throw new Error('TODO: record'); },
    percentile(p) { throw new Error('TODO: percentile'); },
    merge(other) { throw new Error('TODO: merge'); },
    get count() { throw new Error('TODO: count'); },
    get buckets() { throw new Error('TODO: buckets'); },
  };
}

export function correctOmission(samples, expectedIntervalMs) {
  throw new Error('TODO: correctOmission');
}
