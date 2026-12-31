const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function applyMergePatch(target, patch) {
  if (!isObject(patch)) return structuredClone(patch);
  const result = isObject(target) ? structuredClone(target) : {};
  for (const [key, value] of Object.entries(patch)) {
    if (key === '__proto__') continue;
    if (value === null) delete result[key];
    else result[key] = applyMergePatch(result[key], value);
  }
  return result;
}

const fail = (code, message) => Object.assign(new Error(message), { code });

export function createStore() {
  const records = new Map();
  return {
    create(id, data) {
      if (records.has(id)) throw fail('exists', `${id} already exists`);
      const record = { id, data: structuredClone(data), version: 1 };
      records.set(id, record);
      return structuredClone(record);
    },
    get(id) {
      const r = records.get(id);
      return r ? structuredClone(r) : undefined;
    },
    update(id, patch, expectedVersion) {
      const current = records.get(id);
      if (!current) throw fail('not_found', `${id} not found`);
      if (expectedVersion === undefined) throw fail('precondition_required', 'expected version is required');
      if (current.version !== expectedVersion) throw fail('version_conflict', `expected v${expectedVersion}, stored v${current.version}`);
      const next = { id, data: applyMergePatch(current.data, patch), version: current.version + 1 };
      records.set(id, next);
      return structuredClone(next);
    },
  };
}
