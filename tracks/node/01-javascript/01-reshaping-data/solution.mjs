export function groupBy(items, keyFn) {
  const out = new Map();
  for (const item of items) {
    const key = keyFn(item);
    if (!out.has(key)) out.set(key, []);
    out.get(key).push(item);
  }
  return out;
}

export function indexBy(items, keyFn) {
  const out = new Map();
  for (const item of items) out.set(keyFn(item), item);
  return out;
}

export function countBy(items, keyFn) {
  const out = new Map();
  for (const item of items) {
    const key = keyFn(item);
    out.set(key, (out.get(key) ?? 0) + 1);
  }
  return out;
}

export function pick(obj, keys) {
  const out = {};
  for (const key of keys) {
    if (Object.hasOwn(obj, key)) Object.defineProperty(out, key, { value: obj[key], enumerable: true, writable: true, configurable: true });
  }
  return out;
}

export function omit(obj, keys) {
  const drop = new Set(keys);
  const out = {};
  for (const key of Object.keys(obj)) {
    if (!drop.has(key)) out[key] = obj[key];
  }
  return out;
}
