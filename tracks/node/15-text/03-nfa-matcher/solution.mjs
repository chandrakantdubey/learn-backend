export class PatternError extends Error {
  constructor(message, position) {
    super(`${message} at position ${position}`);
    this.name = 'PatternError';
    this.position = position;
  }
}

const QUANTIFIERS = { '*': 'star', '+': 'plus', '?': 'quest' };

// Recursive descent parser. Grammar:
//   alt    = concat ('|' concat)*
//   concat = repeat*
//   repeat = atom ('*' | '+' | '?')?
//   atom   = '(' alt ')' | '.' | '^' | '$' | '\' any | literal
function parse(pattern) {
  const chars = Array.from(pattern);
  let pos = 0;

  function alt() {
    const branches = [concat()];
    while (chars[pos] === '|') {
      pos++;
      branches.push(concat());
    }
    return branches.length === 1 ? branches[0] : { type: 'alt', branches };
  }

  function concat() {
    const items = [];
    while (pos < chars.length && chars[pos] !== '|' && chars[pos] !== ')') items.push(repeat());
    return { type: 'cat', items };
  }

  function repeat() {
    let node = atom();
    const kind = QUANTIFIERS[chars[pos]];
    if (kind) {
      if (node.type === 'bol' || node.type === 'eol') throw new PatternError('cannot repeat an anchor', pos);
      pos++;
      node = { type: kind, node };
      if (QUANTIFIERS[chars[pos]]) throw new PatternError('repeated quantifier', pos);
    }
    return node;
  }

  function atom() {
    const c = chars[pos];
    if (QUANTIFIERS[c]) throw new PatternError('nothing to repeat', pos);
    if (c === '(') {
      pos++;
      const inner = alt();
      if (pos >= chars.length) throw new PatternError('missing )', chars.length);
      pos++; // the ')'
      return inner;
    }
    if (c === '\\') {
      if (pos + 1 >= chars.length) throw new PatternError('trailing backslash', pos);
      const ch = chars[pos + 1];
      pos += 2;
      return { type: 'char', ch };
    }
    pos++;
    if (c === '.') return { type: 'any' };
    if (c === '^') return { type: 'bol' };
    if (c === '$') return { type: 'eol' };
    return { type: 'char', ch: c };
  }

  const ast = alt();
  if (pos < chars.length) throw new PatternError('unmatched )', pos);
  return ast;
}

// Compiles the AST into NFA states. Each node is built with the index of the
// state that follows it, so the fragments are wired together back to front.
// State 0 is the accepting state.
function build(ast) {
  const states = [{ op: 'match' }];
  const add = (s) => states.push(s) - 1;

  function go(node, next) {
    switch (node.type) {
      case 'char': return add({ op: 'char', ch: node.ch, out: next });
      case 'any': return add({ op: 'any', out: next });
      case 'bol': return add({ op: 'bol', out: next });
      case 'eol': return add({ op: 'eol', out: next });
      case 'cat': {
        for (let i = node.items.length - 1; i >= 0; i--) next = go(node.items[i], next);
        return next;
      }
      case 'alt': {
        const starts = node.branches.map((b) => go(b, next));
        let s = starts[starts.length - 1];
        for (let i = starts.length - 2; i >= 0; i--) s = add({ op: 'split', out: starts[i], out2: s });
        return s;
      }
      case 'star': {
        const split = add({ op: 'split', out: -1, out2: next });
        states[split].out = go(node.node, split);
        return split;
      }
      case 'plus': {
        const split = add({ op: 'split', out: -1, out2: next });
        const start = go(node.node, split);
        states[split].out = start;
        return start;
      }
      case 'quest': {
        const body = go(node.node, next);
        return add({ op: 'split', out: body, out2: next });
      }
      default: throw new Error(`unknown node ${node.type}`);
    }
  }

  return { states, start: go(ast, 0) };
}

export function compile(pattern) {
  const { states, start } = build(parse(pattern));

  // Adds `index` and everything reachable without consuming a character.
  function follow(set, index, pos, length) {
    const stack = [index];
    while (stack.length) {
      const i = stack.pop();
      if (set.has(i)) continue;
      set.add(i);
      const s = states[i];
      if (s.op === 'split') stack.push(s.out, s.out2);
      else if (s.op === 'bol' && pos === 0) stack.push(s.out);
      else if (s.op === 'eol' && pos === length) stack.push(s.out);
    }
  }

  return {
    test(text) {
      const chars = Array.from(text);
      let current = new Set();
      for (let pos = 0; ; pos++) {
        follow(current, start, pos, chars.length); // a match may begin at any position
        if (current.has(0)) return true;
        if (pos === chars.length) return false;
        const c = chars[pos];
        const next = new Set();
        for (const i of current) {
          const s = states[i];
          if ((s.op === 'char' && s.ch === c) || (s.op === 'any' && c !== '\n')) {
            follow(next, s.out, pos + 1, chars.length);
          }
        }
        current = next;
      }
    },
  };
}
