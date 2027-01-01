export function createLamport() {
  let time = 0;
  return {
    tick() { return ++time; },
    send() { return ++time; },
    receive(remote) {
      time = Math.max(time, remote) + 1;
      return time;
    },
    get time() { return time; },
  };
}

export function createVector(id) {
  let v = {};
  const bump = () => { v[id] = (v[id] ?? 0) + 1; };
  return {
    tick() { bump(); },
    send() { bump(); return { ...v }; },
    receive(remote) {
      const merged = { ...v };
      for (const [k, n] of Object.entries(remote)) merged[k] = Math.max(merged[k] ?? 0, n);
      v = merged;
      bump();
    },
    snapshot() { return { ...v }; },
  };
}

export function compareVectors(a, b) {
  let less = false;
  let greater = false;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k] ?? 0;
    const y = b[k] ?? 0;
    if (x < y) less = true;
    if (x > y) greater = true;
  }
  if (less && greater) return 'concurrent';
  if (less) return 'before';
  if (greater) return 'after';
  return 'equal';
}
