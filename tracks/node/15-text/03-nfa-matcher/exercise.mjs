export class PatternError extends Error {
  // position: index (in characters) of the offending character in the pattern.
  constructor(message, position) {
    super(`${message} at position ${position}`);
    this.name = 'PatternError';
    this.position = position;
  }
}

// Parses and compiles `pattern`. Throws PatternError on invalid syntax.
// Returns an object with test(text): true if the pattern matches anywhere in text.
export function compile(pattern) {
  throw new Error('TODO: implement compile');
}
