export class CursorError extends Error {
  constructor(message = 'Invalid cursor') {
    super(message);
    this.name = 'CursorError';
  }
}

const isPosInt = (n) => Number.isInteger(n) && n >= 1;

export function paginateOffset(items, { page = 1, pageSize = 20, maxPageSize = 100 } = {}) {
  if (!isPosInt(page)) throw new RangeError('page must be an integer >= 1');
  if (!isPosInt(pageSize) || pageSize > maxPageSize) throw new RangeError(`pageSize must be an integer between 1 and ${maxPageSize}`);
  const start = (page - 1) * pageSize;
  return {
    data: items.slice(start, start + pageSize),
    page,
    pageSize,
    total: items.length,
    totalPages: Math.ceil(items.length / pageSize),
  };
}

export function encodeCursor(id) {
  return Buffer.from(JSON.stringify({ id })).toString('base64url');
}

export function decodeCursor(cursor) {
  if (typeof cursor !== 'string' || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw new CursorError();
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw new CursorError();
  }
  if (parsed === null || typeof parsed !== 'object' || !Number.isFinite(parsed.id)) throw new CursorError();
  return parsed.id;
}

export function paginateCursor(items, { after, limit = 20, maxLimit = 100 } = {}) {
  if (!isPosInt(limit) || limit > maxLimit) throw new RangeError(`limit must be an integer between 1 and ${maxLimit}`);
  const afterId = after === undefined ? -Infinity : decodeCursor(after);
  const rest = items.filter((item) => item.id > afterId);
  const data = rest.slice(0, limit);
  const hasMore = rest.length > limit;
  return { data, nextCursor: hasMore ? encodeCursor(data.at(-1).id) : null };
}
