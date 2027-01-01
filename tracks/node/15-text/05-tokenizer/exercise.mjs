export const MAX_DEPTH = 100;

export class FilterError extends Error {
  // message: `${problem} at line ${line} column ${column}`. line and column are 1-based
  // and counted in code points; offset is the 0-based code point index in the source.
  constructor(message, line, column, offset) {
    super(`${message} at line ${line} column ${column}`);
    this.name = 'FilterError';
    this.line = line;
    this.column = column;
    this.offset = offset;
  }
}

// Splits `src` into tokens: { type, value, offset, line, column }.
// The last token is always { type: 'eof', value: null }. Throws FilterError.
export function tokenize(src) {
  throw new Error('TODO: implement tokenize');
}

// Parses `src` into an AST (see the README for the node shapes). Throws FilterError.
export function parse(src) {
  throw new Error('TODO: implement parse');
}

// Evaluates a parsed filter against a record. Returns a boolean.
export function evaluate(node, record) {
  throw new Error('TODO: implement evaluate');
}
