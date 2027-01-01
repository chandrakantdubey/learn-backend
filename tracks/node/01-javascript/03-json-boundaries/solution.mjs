export function safeJsonParse(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function parseJsonObject(text) {
  const result = safeJsonParse(text);
  if (!result.ok) return result;
  const v = result.value;
  if (v === null || typeof v !== 'object' || Array.isArray(v)) {
    return { ok: false, error: 'expected a JSON object' };
  }
  return result;
}

export function stableStringify(value) {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value) {
  if (value && typeof value.toJSON === 'function') value = value.toJSON();
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = sortKeys(value[key]);
    return out;
  }
  return value;
}
