export class QueryError extends Error {
  constructor(errors) {
    super('Invalid query parameters');
    this.name = 'QueryError';
    this.errors = errors;
  }
}

function parseSort(raw, config, errors) {
  const out = [];
  const seen = new Set();
  for (const part of String(raw).split(',')) {
    const dir = part.startsWith('-') ? 'desc' : 'asc';
    const field = part.replace(/^-/, '');
    if (!config.sortable.includes(field)) {
      errors.push({ param: 'sort', message: `cannot sort by "${field}"` });
    } else if (seen.has(field)) {
      errors.push({ param: 'sort', message: `duplicate sort field "${field}"` });
    } else {
      seen.add(field);
      out.push({ field, dir });
    }
  }
  return out;
}

function parseValue(spec, raw) {
  switch (spec.type) {
    case 'string': return { value: raw };
    case 'enum': return spec.values.includes(raw) ? { value: raw } : { error: `must be one of ${spec.values.join(', ')}` };
    case 'int': return /^-?\d+$/.test(raw) ? { value: Number(raw) } : { error: 'must be an integer' };
    case 'number': return raw.trim() !== '' && Number.isFinite(Number(raw)) ? { value: Number(raw) } : { error: 'must be a number' };
    case 'bool': return raw === 'true' || raw === 'false' ? { value: raw === 'true' } : { error: 'must be true or false' };
    default: return { error: 'unsupported filter type' };
  }
}

export function parseListQuery(query, config) {
  const { sortable, defaultSort, maxLimit = 100, defaultLimit = 20, filterable = {} } = config;
  const errors = [];
  const allowed = new Set(['sort', 'limit', ...Object.keys(filterable)]);

  for (const [key, value] of Object.entries(query)) {
    if (!allowed.has(key)) errors.push({ param: key, message: 'unknown parameter' });
    else if (typeof value !== 'string') errors.push({ param: key, message: 'must be given once' });
  }

  const rawSort = query.sort ?? defaultSort;
  const sort = typeof rawSort === 'string' && rawSort !== '' ? parseSort(rawSort, { sortable }, errors) : [];

  let limit = defaultLimit;
  if (query.limit !== undefined) {
    const n = /^\d+$/.test(String(query.limit)) ? Number(query.limit) : NaN;
    if (!Number.isInteger(n) || n < 1 || n > maxLimit) errors.push({ param: 'limit', message: `must be an integer between 1 and ${maxLimit}` });
    else limit = n;
  }

  const filters = [];
  for (const [name, spec] of Object.entries(filterable)) {
    if (query[name] === undefined || typeof query[name] !== 'string') continue;
    const r = parseValue(spec, query[name]);
    if (r.error) errors.push({ param: name, message: r.error });
    else filters.push({ name, value: r.value });
  }

  if (errors.length) throw new QueryError(errors);
  return { sort, filters, limit };
}

const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export function toSql(parsed, config, table, columnMap = {}) {
  const params = [];
  const where = parsed.filters.map(({ name, value }) => {
    const spec = config.filterable[name];
    const column = spec.column ?? name;
    const op = spec.op ?? '=';
    if (op === 'LIKE') {
      params.push(`%${escapeLike(String(value))}%`);
      return `${column} LIKE ? ESCAPE '\\'`;
    }
    params.push(typeof value === 'boolean' ? Number(value) : value);
    return `${column} ${op} ?`;
  });
  let sql = `SELECT * FROM ${table}`;
  if (where.length) sql += ` WHERE ${where.join(' AND ')}`;
  if (parsed.sort.length) {
    sql += ` ORDER BY ${parsed.sort.map((s) => `${columnMap[s.field] ?? s.field} ${s.dir.toUpperCase()}`).join(', ')}`;
  }
  sql += ' LIMIT ?';
  params.push(parsed.limit);
  return { sql, params };
}
