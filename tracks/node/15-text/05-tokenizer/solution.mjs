export const MAX_DEPTH = 100;

export class FilterError extends Error {
  constructor(message, line, column, offset) {
    super(`${message} at line ${line} column ${column}`);
    this.name = 'FilterError';
    this.line = line;
    this.column = column;
    this.offset = offset;
  }
}

const KEYWORDS = new Set(['and', 'or', 'not', 'in', 'true', 'false', 'null']);
const SIMPLE_ESCAPES = { '"': '"', '\\': '\\', '/': '/', n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' };
const isDigit = (ch) => ch !== undefined && ch >= '0' && ch <= '9';
const isIdentStart = (ch) => ch !== undefined && /^[A-Za-z_]$/.test(ch);
const isIdentChar = (ch) => ch !== undefined && /^[A-Za-z0-9_]$/.test(ch);
const isHex4 = (chars) => chars.length === 4 && chars.every((c) => c !== undefined && /^[0-9a-fA-F]$/.test(c));

export function tokenize(src) {
  const c = Array.from(src);
  const tokens = [];
  let i = 0;
  let line = 1;
  let lineStart = 0;

  const fail = (message, at) => {
    throw new FilterError(message, line, at - lineStart + 1, at);
  };

  while (i < c.length) {
    const ch = c[i];
    if (ch === '\n') {
      i++;
      line++;
      lineStart = i;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i++;
      continue;
    }
    const start = i;
    const push = (type, value) =>
      tokens.push({ type, value, offset: start, line, column: start - lineStart + 1 });

    if (ch === '"') {
      i++;
      let out = '';
      for (;;) {
        if (i >= c.length || c[i] === '\n') fail('unterminated string', start);
        const d = c[i];
        if (d === '"') {
          i++;
          break;
        }
        if (d !== '\\') {
          out += d;
          i++;
          continue;
        }
        const esc = c[i + 1];
        if (esc === undefined || esc === '\n') fail('unterminated string', start);
        if (esc === 'u') {
          const unit = (at) => {
            const digits = c.slice(at + 2, at + 6);
            if (c[at] !== '\\' || c[at + 1] !== 'u' || !isHex4(digits)) return -1;
            return parseInt(digits.join(''), 16);
          };
          const hi = unit(i);
          if (hi < 0 || (hi >= 0xdc00 && hi <= 0xdfff)) fail('invalid \\u escape', i);
          if (hi >= 0xd800 && hi <= 0xdbff) {
            const lo = unit(i + 6);
            if (lo < 0xdc00 || lo > 0xdfff) fail('invalid \\u escape', i);
            out += String.fromCodePoint((hi - 0xd800) * 0x400 + (lo - 0xdc00) + 0x10000);
            i += 12;
          } else {
            out += String.fromCodePoint(hi);
            i += 6;
          }
          continue;
        }
        if (!Object.hasOwn(SIMPLE_ESCAPES, esc)) fail(`invalid escape \\${esc}`, i);
        out += SIMPLE_ESCAPES[esc];
        i += 2;
      }
      push('string', out);
    } else if (isDigit(ch) || ch === '-') {
      let j = i;
      if (c[j] === '-') j++;
      if (!isDigit(c[j])) fail("unexpected character '-'", i);
      if (c[j] === '0') j++;
      else while (isDigit(c[j])) j++;
      if (c[j] === '.') {
        j++;
        if (!isDigit(c[j])) fail('invalid number', i);
        while (isDigit(c[j])) j++;
      }
      if (isIdentChar(c[j]) || c[j] === '.') fail('invalid number', i);
      push('number', Number(c.slice(i, j).join('')));
      i = j;
    } else if (isIdentStart(ch)) {
      let j = i;
      while (isIdentChar(c[j]) || c[j] === '.') j++;
      const word = c.slice(i, j).join('');
      if (!word.split('.').every((s) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s))) {
        fail('invalid identifier', i);
      }
      push(KEYWORDS.has(word) ? 'keyword' : 'ident', word);
      i = j;
    } else if (ch === '=') {
      push('op', '=');
      i++;
    } else if (ch === '!') {
      if (c[i + 1] !== '=') fail("unexpected character '!'", i);
      push('op', '!=');
      i += 2;
    } else if (ch === '<' || ch === '>') {
      if (c[i + 1] === '=') {
        push('op', ch + '=');
        i += 2;
      } else {
        push('op', ch);
        i++;
      }
    } else if ('()[],'.includes(ch)) {
      push('punct', ch);
      i++;
    } else {
      fail(`unexpected character '${ch}'`, i);
    }
  }
  tokens.push({ type: 'eof', value: null, offset: c.length, line, column: c.length - lineStart + 1 });
  return tokens;
}

function describe(tok) {
  switch (tok.type) {
    case 'eof': return 'end of input';
    case 'string': return `string ${JSON.stringify(tok.value)}`;
    case 'number': return `number ${tok.value}`;
    case 'ident': return `identifier ${tok.value}`;
    default: return `'${tok.value}'`;
  }
}

export function parse(src) {
  const tokens = tokenize(src);
  let p = 0;
  let depth = 0;
  const peek = () => tokens[p];
  const isKeyword = (tok, word) => tok.type === 'keyword' && tok.value === word;
  const isPunct = (tok, ch) => tok.type === 'punct' && tok.value === ch;
  const fail = (tok, message) => {
    throw new FilterError(message, tok.line, tok.column, tok.offset);
  };
  const unexpected = (tok, expected) => fail(tok, `expected ${expected}, found ${describe(tok)}`);
  const enter = (tok) => {
    if (++depth > MAX_DEPTH) fail(tok, 'nesting too deep');
  };
  const expectPunct = (ch) => {
    if (!isPunct(peek(), ch)) unexpected(peek(), `'${ch}'`);
    p++;
  };

  function parseValue() {
    const tok = peek();
    if (tok.type === 'string' || tok.type === 'number') {
      p++;
      return tok.value;
    }
    if (isKeyword(tok, 'true')) { p++; return true; }
    if (isKeyword(tok, 'false')) { p++; return false; }
    if (isKeyword(tok, 'null')) { p++; return null; }
    return unexpected(tok, 'a value');
  }

  function parsePrimary() {
    const tok = peek();
    if (isPunct(tok, '(')) {
      enter(tok);
      p++;
      const inner = parseOr();
      expectPunct(')');
      depth--;
      return inner;
    }
    if (tok.type !== 'ident') return unexpected(tok, 'a field name or (');
    p++;
    const next = peek();
    if (next.type === 'op') {
      p++;
      return { type: 'cmp', field: tok.value, op: next.value, value: parseValue() };
    }
    if (isKeyword(next, 'in')) {
      p++;
      expectPunct('[');
      const values = [];
      if (!isPunct(peek(), ']')) {
        values.push(parseValue());
        while (isPunct(peek(), ',')) {
          p++;
          values.push(parseValue());
        }
      }
      expectPunct(']');
      return { type: 'in', field: tok.value, values };
    }
    return unexpected(next, "a comparison operator or 'in'");
  }

  function parseNot() {
    const tok = peek();
    if (!isKeyword(tok, 'not')) return parsePrimary();
    enter(tok);
    p++;
    const operand = parseNot();
    depth--;
    return { type: 'not', operand };
  }

  function parseAnd() {
    let left = parseNot();
    while (isKeyword(peek(), 'and')) {
      p++;
      left = { type: 'and', left, right: parseNot() };
    }
    return left;
  }

  function parseOr() {
    let left = parseAnd();
    while (isKeyword(peek(), 'or')) {
      p++;
      left = { type: 'or', left, right: parseAnd() };
    }
    return left;
  }

  const ast = parseOr();
  if (peek().type !== 'eof') unexpected(peek(), "'and', 'or' or end of input");
  return ast;
}

function lookup(record, path) {
  let cur = record;
  for (const seg of path.split('.')) {
    if (cur === null || typeof cur !== 'object' || Array.isArray(cur) || !Object.hasOwn(cur, seg)) return null;
    cur = cur[seg];
  }
  return cur === undefined ? null : cur;
}

function compareStrings(a, b) {
  const x = Array.from(a, (ch) => ch.codePointAt(0));
  const y = Array.from(b, (ch) => ch.codePointAt(0));
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  }
  return Math.sign(x.length - y.length);
}

function compare(op, a, b) {
  let order;
  if (typeof a === 'number' && typeof b === 'number') order = Math.sign(a - b);
  else if (typeof a === 'string' && typeof b === 'string') order = compareStrings(a, b);
  else return false;
  if (op === '<') return order < 0;
  if (op === '<=') return order <= 0;
  if (op === '>') return order > 0;
  return order >= 0;
}

export function evaluate(node, record) {
  switch (node.type) {
    case 'or': return evaluate(node.left, record) || evaluate(node.right, record);
    case 'and': return evaluate(node.left, record) && evaluate(node.right, record);
    case 'not': return !evaluate(node.operand, record);
    case 'in': {
      const v = lookup(record, node.field);
      return node.values.some((x) => x === v);
    }
    case 'cmp': {
      const v = lookup(record, node.field);
      if (node.op === '=') return v === node.value;
      if (node.op === '!=') return v !== node.value;
      return compare(node.op, v, node.value);
    }
    default:
      throw new Error(`unknown node type ${node.type}`);
  }
}
