export class PatternError extends Error {
  // position: index, in characters (code points), of the offending character.
  constructor(message, position) {
    super(`${message} at position ${position}`);
    this.name = 'PatternError';
    this.position = position;
  }
}

// Parses `pattern` and returns the list of risky constructs as
// { kind, position, reason }, sorted by position, then kind.
// Throws PatternError for invalid syntax.
export function analyze(pattern) {
  throw new Error('TODO: implement analyze');
}

// Checks `input` against `pattern` with the host regular expression engine,
// but only after the length and pattern checks.
// Returns { ok, reason } where reason is null, 'too-long', 'unsafe-pattern' or 'no-match'.
export function validate(pattern, input, { maxLength = 1000 } = {}) {
  throw new Error('TODO: implement validate');
}

// Returns an object that maps each id to a safe pattern equivalent to the
// dangerous pattern with that id (see the README for the table).
export function rewrites() {
  throw new Error('TODO: implement rewrites');
}
