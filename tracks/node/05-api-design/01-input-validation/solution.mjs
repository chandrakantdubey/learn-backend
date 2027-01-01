const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function join(path, key) {
  return path ? `${path}.${key}` : key;
}

function check(node, value, path, errors) {
  if (value === null) {
    if (node.nullable) return { value: null };
    errors.push({ path, code: 'type', message: `${path || 'value'} must not be null` });
    return { invalid: true };
  }
  const fail = (code, message) => {
    errors.push({ path, code, message });
    return { invalid: true };
  };

  switch (node.type) {
    case 'string': {
      if (typeof value !== 'string') return fail('type', 'must be a string');
      const v = node.trim ? value.trim() : value;
      if (node.minLength !== undefined && v.length < node.minLength) return fail('minLength', `must be at least ${node.minLength} characters`);
      if (node.maxLength !== undefined && v.length > node.maxLength) return fail('maxLength', `must be at most ${node.maxLength} characters`);
      if (node.enum && !node.enum.includes(v)) return fail('enum', `must be one of ${node.enum.join(', ')}`);
      if (node.pattern && !node.pattern.test(v)) return fail('pattern', 'has an invalid format');
      return { value: v };
    }
    case 'integer':
    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return fail('type', `must be a ${node.type}`);
      if (node.type === 'integer' && !Number.isInteger(value)) return fail('type', 'must be an integer');
      if (node.min !== undefined && value < node.min) return fail('min', `must be >= ${node.min}`);
      if (node.max !== undefined && value > node.max) return fail('max', `must be <= ${node.max}`);
      return { value };
    }
    case 'boolean':
      return typeof value === 'boolean' ? { value } : fail('type', 'must be a boolean');
    case 'array': {
      if (!Array.isArray(value)) return fail('type', 'must be an array');
      if (node.minItems !== undefined && value.length < node.minItems) return fail('minItems', `must have at least ${node.minItems} items`);
      if (node.maxItems !== undefined && value.length > node.maxItems) return fail('maxItems', `must have at most ${node.maxItems} items`);
      const out = [];
      let bad = false;
      value.forEach((item, i) => {
        const r = node.items ? check(node.items, item, `${path}[${i}]`, errors) : { value: item };
        if (r.invalid) bad = true;
        else out.push(r.value);
      });
      return bad ? { invalid: true } : { value: out };
    }
    case 'object': {
      if (!isPlainObject(value)) return fail('type', 'must be an object');
      const out = {};
      let bad = false;
      for (const [key, child] of Object.entries(node.properties ?? {})) {
        const childPath = join(path, key);
        const present = Object.hasOwn(value, key) && value[key] !== undefined;
        if (!present) {
          if ('default' in child) out[key] = child.default;
          else if (!child.optional) {
            errors.push({ path: childPath, code: 'required', message: `${childPath} is required` });
            bad = true;
          }
          continue;
        }
        const r = check(child, value[key], childPath, errors);
        if (r.invalid) bad = true;
        else out[key] = r.value;
      }
      return bad ? { invalid: true } : { value: out };
    }
    default:
      throw new Error(`unknown schema type ${node.type}`);
  }
}

export function validate(schema, input) {
  const errors = [];
  const result = check(schema, input, '', errors);
  return errors.length ? { ok: false, errors } : { ok: true, value: result.value };
}
