export class PatternError extends Error {
  constructor(message, position) {
    super(`${message} at position ${position}`);
    this.name = 'PatternError';
    this.position = position;
  }
}

// ---- character sets ----------------------------------------------------
// A set is a JS Set of code points drawn from a finite universe: U+0000 to
// U+00FF plus every code point that appears in the pattern. Two sets overlap
// when they share a member of that universe.

const isDigit = (c) => c >= 48 && c <= 57;
const isWord = (c) => isDigit(c) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
const isSpace = (c) => c === 32 || (c >= 9 && c <= 13);
const not = (f) => (c) => !f(c);
const CLASS_ESCAPES = {
  d: isDigit, D: not(isDigit),
  w: isWord, W: not(isWord),
  s: isSpace, S: not(isSpace),
};

function overlaps(a, b) {
  for (const x of a) if (b.has(x)) return true;
  return false;
}

function union(...sets) {
  const out = new Set();
  for (const s of sets) for (const x of s) out.add(x);
  return out;
}

// ---- parser ------------------------------------------------------------
// Nodes: { type: 'set', set } | { type: 'empty' } | { type: 'group', alts: [seq] }
//        { type: 'seq', items } | { type: 'repeat', node, min, unbounded, position }

function parse(pattern) {
  const chars = Array.from(pattern);
  const n = chars.length;
  const universe = [...new Set([...Array(256).keys(), ...chars.map((c) => c.codePointAt(0))])];
  const setOf = (pred) => ({ type: 'set', set: new Set(universe.filter(pred)) });
  let i = 0;

  // Reads a quantifier at i without consuming it.
  function peekQuantifier() {
    const c = chars[i];
    if (c === '*') return { min: 0, unbounded: true, length: 1 };
    if (c === '+') return { min: 1, unbounded: true, length: 1 };
    if (c === '?') return { min: 0, unbounded: false, length: 1 };
    if (c === '{') {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(chars.slice(i, i + 24).join(''));
      if (!m) return null;
      const min = Number(m[1]);
      const unbounded = m[2] !== undefined && m[3] === '';
      if (m[3]) {
        if (Number(m[3]) < min) throw new PatternError('invalid repeat count', i);
      }
      return { min, unbounded, length: m[0].length };
    }
    return null;
  }

  function parseAlt() {
    const alts = [parseSeq()];
    while (chars[i] === '|') {
      i++;
      alts.push(parseSeq());
    }
    return { type: 'group', alts };
  }

  function parseSeq() {
    const items = [];
    while (i < n && chars[i] !== '|' && chars[i] !== ')') {
      if (peekQuantifier()) throw new PatternError('nothing to repeat', i);
      const anchor = chars[i] === '^' || chars[i] === '$';
      const atom = parseAtom();
      const q = anchor ? null : peekQuantifier();
      if (q) {
        items.push({ type: 'repeat', node: atom, min: q.min, unbounded: q.unbounded, position: i });
        i += q.length;
      } else {
        items.push(atom);
      }
    }
    return { type: 'seq', items };
  }

  function parseAtom() {
    const c = chars[i];
    if (c === '(') {
      i++;
      if (chars[i] === '?') {
        if (chars[i + 1] !== ':') throw new PatternError('unsupported group', i);
        i += 2;
      }
      const group = parseAlt();
      if (i >= n) throw new PatternError('missing )', n);
      i++;
      return group;
    }
    if (c === '[') return parseClass();
    if (c === '.') { i++; return setOf((x) => x !== 10); }
    if (c === '^' || c === '$') { i++; return { type: 'empty' }; }
    if (c === '\\') {
      if (i + 1 >= n) throw new PatternError('trailing backslash', i);
      const e = chars[i + 1];
      i += 2;
      if (CLASS_ESCAPES[e]) return setOf(CLASS_ESCAPES[e]);
      const cp = e.codePointAt(0);
      return setOf((x) => x === cp);
    }
    i++;
    const cp = c.codePointAt(0);
    return setOf((x) => x === cp);
  }

  // One member of a class: { pred } for \d and friends, { cp } for a character.
  function classItem(start) {
    let c = chars[i];
    if (c === '\\') {
      if (i + 1 >= n) throw new PatternError('trailing backslash', i);
      c = chars[i + 1];
      i += 2;
      if (CLASS_ESCAPES[c]) return { pred: CLASS_ESCAPES[c] };
      return { cp: c.codePointAt(0) };
    }
    i++;
    return { cp: c.codePointAt(0) };
  }

  function parseClass() {
    const start = i;
    i++;
    const negate = chars[i] === '^';
    if (negate) i++;
    const preds = [];
    for (;;) {
      if (i >= n) throw new PatternError('unterminated class', start);
      if (chars[i] === ']') { i++; break; }
      const from = i;
      const lo = classItem();
      if (lo.pred) { preds.push(lo.pred); continue; }
      if (chars[i] === '-' && i + 1 < n && chars[i + 1] !== ']') {
        i++;
        const hi = classItem();
        if (hi.pred) {
          preds.push((x) => x === lo.cp, (x) => x === 45, hi.pred);
        } else {
          if (hi.cp < lo.cp) throw new PatternError('invalid range', from);
          preds.push((x) => x >= lo.cp && x <= hi.cp);
        }
      } else {
        preds.push((x) => x === lo.cp);
      }
    }
    const inClass = (x) => preds.some((p) => p(x));
    return setOf(negate ? not(inClass) : inClass);
  }

  const tree = parseAlt();
  if (i < n) throw new PatternError('unmatched )', i);
  return tree;
}

// ---- analysis ----------------------------------------------------------

function nullable(node) {
  switch (node.type) {
    case 'set': return false;
    case 'empty': return true;
    case 'group': return node.alts.some(nullable);
    case 'seq': return node.items.every(nullable);
    default: return node.min === 0 || nullable(node.node);
  }
}

function first(node) {
  switch (node.type) {
    case 'set': return node.set;
    case 'empty': return new Set();
    case 'group': return union(...node.alts.map(first));
    case 'seq': {
      const out = new Set();
      for (const item of node.items) {
        for (const x of first(item)) out.add(x);
        if (!nullable(item)) break;
      }
      return out;
    }
    default: return first(node.node);
  }
}

function last(node) {
  switch (node.type) {
    case 'set': return node.set;
    case 'empty': return new Set();
    case 'group': return union(...node.alts.map(last));
    case 'seq': {
      const out = new Set();
      for (let k = node.items.length - 1; k >= 0; k--) {
        for (const x of last(node.items[k])) out.add(x);
        if (!nullable(node.items[k])) break;
      }
      return out;
    }
    default: return last(node.node);
  }
}

function children(node) {
  if (node.type === 'group') return node.alts;
  if (node.type === 'seq') return node.items;
  if (node.type === 'repeat') return [node.node];
  return [];
}

function containsUnbounded(node) {
  if (node.type === 'repeat' && node.unbounded) return true;
  return children(node).some(containsUnbounded);
}

function hasOverlappingAlternatives(node) {
  if (node.type === 'group' && node.alts.length > 1) {
    const firsts = node.alts.map(first);
    for (let a = 0; a < firsts.length; a++) {
      for (let b = a + 1; b < firsts.length; b++) {
        if (overlaps(firsts[a], firsts[b])) return true;
      }
    }
  }
  return children(node).some(hasOverlappingAlternatives);
}

export function analyze(pattern) {
  const findings = [];
  const add = (kind, position, reason) => findings.push({ kind, position, reason });

  function walk(node) {
    if (node.type === 'repeat' && node.unbounded) {
      const body = node.node;
      if (containsUnbounded(body) && overlaps(first(body), last(body))) {
        add('nested-quantifier', node.position,
          'an unbounded repeat wraps a body that contains another unbounded repeat, and the body can end with a character it can also start with, so one run of text can be split between the iterations in exponentially many ways');
      }
      if (hasOverlappingAlternatives(body)) {
        add('overlapping-alternation', node.position,
          'an unbounded repeat wraps an alternation whose branches can start with the same character, so the engine may try each branch for every repetition');
      }
    }
    if (node.type === 'seq') {
      for (let k = 1; k < node.items.length; k++) {
        const a = node.items[k - 1];
        const b = node.items[k];
        if (a.type === 'repeat' && a.unbounded && b.type === 'repeat' && b.unbounded
            && overlaps(last(a), first(b))) {
          add('adjacent-overlap', b.position,
            'two unbounded repeats follow each other and can match the same characters, so the text can be divided between them in many ways (polynomial time)');
        }
      }
    }
    children(node).forEach(walk);
  }

  walk(parse(pattern));
  return findings.sort((x, y) => x.position - y.position || (x.kind < y.kind ? -1 : x.kind > y.kind ? 1 : 0));
}

// ---- validation --------------------------------------------------------

function countCodePoints(text) {
  let count = 0;
  for (const _ of text) count++;
  return count;
}

export function validate(pattern, input, { maxLength = 1000 } = {}) {
  if (!Number.isInteger(maxLength) || maxLength < 1) {
    throw new RangeError('maxLength must be a positive integer');
  }
  if (countCodePoints(input) > maxLength) return { ok: false, reason: 'too-long' };
  if (analyze(pattern).length > 0) return { ok: false, reason: 'unsafe-pattern' };
  return new RegExp(pattern).test(input)
    ? { ok: true, reason: null }
    : { ok: false, reason: 'no-match' };
}

// ---- rewrites ----------------------------------------------------------

export function rewrites() {
  return {
    'nested-plus': '^a+$',
    'alternation': '^a+$',
    'words': '^(?:\\w+\\s)*\\w*$',
    'double-x': '^x{2,}y$',
    'padded-words': '^\\s*\\w[\\w\\s]*$',
    'comma-lists': '^(?:.*,)?$',
  };
}
