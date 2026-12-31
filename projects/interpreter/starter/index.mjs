export class LangError extends Error {
  constructor(kind, line, message, output = []) {
    super(`[line ${line}] ${message}`);
    this.name = 'LangError';
    this.kind = kind;
    this.line = line;
    this.output = output;
  }
}

export function tokenize(source) {
  throw new Error('TODO: tokenize');
}

export function run(source, { maxSteps = 1_000_000, maxDepth = 200 } = {}) {
  throw new Error('TODO: run');
}
