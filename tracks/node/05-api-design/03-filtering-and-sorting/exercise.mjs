export class QueryError extends Error {
  constructor(errors) {
    super('Invalid query parameters');
    this.name = 'QueryError';
    this.errors = errors;
  }
}

export function parseListQuery(query, config) {
  throw new Error('TODO: implement parseListQuery');
}

export function toSql(parsed, config, table, columnMap = {}) {
  throw new Error('TODO: implement toSql');
}
