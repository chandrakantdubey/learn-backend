export class ConfigError extends Error {
  constructor(problems) {
    super(`Invalid configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

const BOOL = new Map([['true', true], ['1', true], ['yes', true], ['false', false], ['0', false], ['no', false]]);

export function loadConfig(env, schema) {
  const out = {};
  const problems = [];
  for (const [key, spec] of Object.entries(schema)) {
    const raw = env[key];
    if (raw === undefined || raw === '') {
      if ('default' in spec) out[key] = spec.default;
      else if (spec.required) problems.push(`${key} is required`);
      continue;
    }
    const shown = spec.secret ? '<hidden>' : JSON.stringify(raw);
    switch (spec.type) {
      case 'string':
        out[key] = raw;
        break;
      case 'int': {
        if (!/^-?\d+$/.test(raw)) { problems.push(`${key} must be an integer, got ${shown}`); break; }
        const n = Number.parseInt(raw, 10);
        if (spec.min !== undefined && n < spec.min) problems.push(`${key} must be >= ${spec.min}, got ${n}`);
        else if (spec.max !== undefined && n > spec.max) problems.push(`${key} must be <= ${spec.max}, got ${n}`);
        else out[key] = n;
        break;
      }
      case 'bool': {
        const v = BOOL.get(raw.toLowerCase());
        if (v === undefined) problems.push(`${key} must be a boolean (true/false/1/0/yes/no), got ${shown}`);
        else out[key] = v;
        break;
      }
      case 'enum':
        if (spec.values.includes(raw)) out[key] = raw;
        else problems.push(`${key} must be one of ${spec.values.join(', ')}, got ${shown}`);
        break;
      default:
        problems.push(`${key} has unknown type ${spec.type}`);
    }
  }
  if (problems.length) throw new ConfigError(problems);
  return Object.freeze(out);
}
