export class LangError extends Error {
  constructor(kind, line, message, output = []) {
    super(`[line ${line}] ${message}`);
    this.name = 'LangError';
    this.kind = kind;
    this.line = line;
    this.output = output;
  }
}

// ------------------------------------------------------------------ scanner

const KEYWORDS = {
  and: 'AND', or: 'OR', var: 'VAR', fun: 'FUN', if: 'IF', else: 'ELSE', while: 'WHILE', for: 'FOR',
  return: 'RETURN', print: 'PRINT', true: 'TRUE', false: 'FALSE', nil: 'NIL',
};
const SINGLE = { '(': 'LEFT_PAREN', ')': 'RIGHT_PAREN', '{': 'LEFT_BRACE', '}': 'RIGHT_BRACE', '[': 'LEFT_BRACKET', ']': 'RIGHT_BRACKET', ',': 'COMMA', ';': 'SEMICOLON', '+': 'PLUS', '-': 'MINUS', '*': 'STAR', '%': 'PERCENT' };
const PAIRS = { '!': ['BANG', 'BANG_EQUAL'], '=': ['EQUAL', 'EQUAL_EQUAL'], '<': ['LESS', 'LESS_EQUAL'], '>': ['GREATER', 'GREATER_EQUAL'] };
const isDigit = (c) => c >= '0' && c <= '9';
const isAlpha = (c) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_';

export function tokenize(source) {
  const tokens = [];
  let i = 0;
  let line = 1;
  const add = (type, lexeme, literal = null, atLine = line) => tokens.push({ type, lexeme, literal, line: atLine });

  while (i < source.length) {
    const c = source[i];
    if (c === '\n') { line++; i++; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') i++;
      continue;
    }
    if (c === '/') { add('SLASH', '/'); i++; continue; }
    if (SINGLE[c]) { add(SINGLE[c], c); i++; continue; }
    if (PAIRS[c]) {
      if (source[i + 1] === '=') { add(PAIRS[c][1], `${c}=`); i += 2; } else { add(PAIRS[c][0], c); i++; }
      continue;
    }
    if (c === '"') {
      const startLine = line;
      let value = '';
      let j = i + 1;
      for (;;) {
        if (j >= source.length) throw new LangError('syntax', startLine, 'Unterminated string');
        const d = source[j];
        if (d === '"') break;
        if (d === '\n') line++;
        if (d === '\\') {
          const e = source[j + 1];
          const map = { n: '\n', t: '\t', '"': '"', '\\': '\\' };
          if (!(e in map)) throw new LangError('syntax', line, `Invalid escape sequence \\${e ?? ''}`);
          value += map[e];
          j += 2;
          continue;
        }
        value += d;
        j++;
      }
      add('STRING', source.slice(i, j + 1), value, startLine);
      i = j + 1;
      continue;
    }
    if (isDigit(c)) {
      let j = i;
      while (isDigit(source[j])) j++;
      if (source[j] === '.' && isDigit(source[j + 1])) { j++; while (isDigit(source[j])) j++; }
      add('NUMBER', source.slice(i, j), Number(source.slice(i, j)));
      i = j;
      continue;
    }
    if (isAlpha(c)) {
      let j = i;
      while (j < source.length && (isAlpha(source[j]) || isDigit(source[j]))) j++;
      const word = source.slice(i, j);
      add(Object.hasOwn(KEYWORDS, word) ? KEYWORDS[word] : 'IDENTIFIER', word);
      i = j;
      continue;
    }
    throw new LangError('syntax', line, `Unexpected character '${c}'`);
  }
  add('EOF', '');
  return tokens;
}

// ------------------------------------------------------------------ parser

function parse(tokens) {
  let current = 0;
  let functionDepth = 0;
  const peek = () => tokens[current];
  const previous = () => tokens[current - 1];
  const check = (type) => peek().type === type;
  const advance = () => tokens[current++];
  const match = (...types) => (types.includes(peek().type) ? (advance(), true) : false);
  const fail = (token, message) => new LangError('syntax', token.line, `${message}${token.type === 'EOF' ? ' at end of input' : ` at '${token.lexeme}'`}`);
  const consume = (type, message) => (check(type) ? advance() : (() => { throw fail(peek(), message); })());

  function declaration() {
    if (match('VAR')) return varDecl();
    if (match('FUN')) return funDecl();
    return statement();
  }

  function varDecl() {
    const name = consume('IDENTIFIER', 'Expected variable name');
    const init = match('EQUAL') ? expression() : null;
    consume('SEMICOLON', "Expected ';' after variable declaration");
    return { type: 'Var', name: name.lexeme, init, line: name.line };
  }

  function funDecl() {
    const name = consume('IDENTIFIER', 'Expected function name');
    consume('LEFT_PAREN', "Expected '(' after function name");
    const params = [];
    if (!check('RIGHT_PAREN')) {
      do params.push(consume('IDENTIFIER', 'Expected parameter name').lexeme); while (match('COMMA'));
    }
    consume('RIGHT_PAREN', "Expected ')' after parameters");
    consume('LEFT_BRACE', "Expected '{' before function body");
    functionDepth++;
    const body = block();
    functionDepth--;
    return { type: 'Fun', name: name.lexeme, params, body, line: name.line };
  }

  function block() {
    const body = [];
    while (!check('RIGHT_BRACE') && !check('EOF')) body.push(declaration());
    consume('RIGHT_BRACE', "Expected '}' after block");
    return body;
  }

  function statement() {
    if (match('PRINT')) {
      const line = previous().line;
      const value = expression();
      consume('SEMICOLON', "Expected ';' after value");
      return { type: 'Print', value, line };
    }
    if (match('LEFT_BRACE')) return { type: 'Block', body: block() };
    if (match('IF')) {
      const line = previous().line;
      consume('LEFT_PAREN', "Expected '(' after 'if'");
      const cond = expression();
      consume('RIGHT_PAREN', "Expected ')' after condition");
      const then = statement();
      return { type: 'If', cond, then, otherwise: match('ELSE') ? statement() : null, line };
    }
    if (match('WHILE')) {
      const line = previous().line;
      consume('LEFT_PAREN', "Expected '(' after 'while'");
      const cond = expression();
      consume('RIGHT_PAREN', "Expected ')' after condition");
      return { type: 'While', cond, body: statement(), line };
    }
    if (match('FOR')) return forStatement();
    if (match('RETURN')) {
      const keyword = previous();
      if (functionDepth === 0) throw fail(keyword, "Can't return from top-level code");
      const value = check('SEMICOLON') ? null : expression();
      consume('SEMICOLON', "Expected ';' after return value");
      return { type: 'Return', value, line: keyword.line };
    }
    const expr = expression();
    consume('SEMICOLON', "Expected ';' after expression");
    return { type: 'Expr', expr, line: previous().line };
  }

  function forStatement() {
    const line = previous().line;
    consume('LEFT_PAREN', "Expected '(' after 'for'");
    let init = null;
    if (match('SEMICOLON')) init = null;
    else if (match('VAR')) init = varDecl();
    else {
      const expr = expression();
      consume('SEMICOLON', "Expected ';' after loop initializer");
      init = { type: 'Expr', expr, line };
    }
    const cond = check('SEMICOLON') ? { type: 'Literal', value: true } : expression();
    consume('SEMICOLON', "Expected ';' after loop condition");
    const step = check('RIGHT_PAREN') ? null : expression();
    consume('RIGHT_PAREN', "Expected ')' after for clauses");
    let body = statement();
    if (step) body = { type: 'Block', body: [body, { type: 'Expr', expr: step, line }] };
    let loop = { type: 'While', cond, body, line };
    if (init) loop = { type: 'Block', body: [init, loop] };
    return loop;
  }

  function expression() {
    return assignment();
  }

  function assignment() {
    const expr = or();
    if (match('EQUAL')) {
      const equals = previous();
      const value = assignment();
      if (expr.type === 'Variable') return { type: 'Assign', name: expr.name, value, line: equals.line };
      if (expr.type === 'Index') return { type: 'SetIndex', target: expr.target, index: expr.index, value, line: equals.line };
      throw fail(equals, 'Invalid assignment target');
    }
    return expr;
  }

  function binaryLevel(next, ...ops) {
    return () => {
      let left = next();
      while (match(...ops)) {
        const op = previous();
        left = { type: ['AND', 'OR'].includes(op.type) ? 'Logical' : 'Binary', op: op.type, left, right: next(), line: op.line };
      }
      return left;
    };
  }

  const primaryRef = () => primary();
  const unaryRef = () => unary();
  const or = binaryLevel(() => and(), 'OR');
  const and = binaryLevel(() => equality(), 'AND');
  const equality = binaryLevel(() => comparison(), 'EQUAL_EQUAL', 'BANG_EQUAL');
  const comparison = binaryLevel(() => term(), 'GREATER', 'GREATER_EQUAL', 'LESS', 'LESS_EQUAL');
  const term = binaryLevel(() => factor(), 'PLUS', 'MINUS');
  const factor = binaryLevel(unaryRef, 'STAR', 'SLASH', 'PERCENT');

  function unary() {
    if (match('BANG', 'MINUS')) {
      const op = previous();
      return { type: 'Unary', op: op.type, operand: unary(), line: op.line };
    }
    return call();
  }

  function call() {
    let expr = primaryRef();
    for (;;) {
      if (match('LEFT_PAREN')) {
        const paren = previous();
        const args = [];
        if (!check('RIGHT_PAREN')) {
          do args.push(expression()); while (match('COMMA'));
        }
        consume('RIGHT_PAREN', "Expected ')' after arguments");
        expr = { type: 'Call', callee: expr, args, line: paren.line };
      } else if (match('LEFT_BRACKET')) {
        const bracket = previous();
        const index = expression();
        consume('RIGHT_BRACKET', "Expected ']' after index");
        expr = { type: 'Index', target: expr, index, line: bracket.line };
      } else break;
    }
    return expr;
  }

  function primary() {
    if (match('NUMBER', 'STRING')) return { type: 'Literal', value: previous().literal };
    if (match('TRUE')) return { type: 'Literal', value: true };
    if (match('FALSE')) return { type: 'Literal', value: false };
    if (match('NIL')) return { type: 'Literal', value: null };
    if (match('IDENTIFIER')) return { type: 'Variable', name: previous().lexeme, line: previous().line };
    if (match('LEFT_PAREN')) {
      const expr = expression();
      consume('RIGHT_PAREN', "Expected ')' after expression");
      return expr;
    }
    if (match('LEFT_BRACKET')) {
      const items = [];
      if (!check('RIGHT_BRACKET')) {
        do items.push(expression()); while (match('COMMA'));
      }
      consume('RIGHT_BRACKET', "Expected ']' after list items");
      return { type: 'List', items };
    }
    throw fail(peek(), 'Expected expression');
  }

  const program = [];
  while (!check('EOF')) program.push(declaration());
  return program;
}

// ------------------------------------------------------------------ interpreter

class Environment {
  constructor(parent = null) {
    this.vars = new Map();
    this.parent = parent;
  }

  lookup(name) {
    for (let env = this; env; env = env.parent) if (env.vars.has(name)) return env;
    return null;
  }
}

class ReturnSignal {
  constructor(value) { this.value = value; }
}

class LangFunction {
  constructor(decl, closure) { this.decl = decl; this.closure = closure; }
}

class Native {
  constructor(name, arity, fn) { this.name = name; this.arity = arity; this.fn = fn; }
}

const typeOf = (v) => {
  if (v === null) return 'nil';
  if (typeof v === 'number') return 'number';
  if (typeof v === 'string') return 'string';
  if (typeof v === 'boolean') return 'bool';
  if (Array.isArray(v)) return 'list';
  return 'function';
};

function stringify(value, nested = false) {
  if (value === null) return 'nil';
  if (typeof value === 'string') return nested ? JSON.stringify(value) : value;
  if (typeof value === 'number') return Object.is(value, -0) ? '0' : String(value);
  if (typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `[${value.map((v) => stringify(v, true)).join(', ')}]`;
  if (value instanceof LangFunction) return `<fn ${value.decl.name}>`;
  return `<native fn ${value.name}>`;
}

export function run(source, { maxSteps = 1_000_000, maxDepth = 200 } = {}) {
  const program = parse(tokenize(source));
  const output = [];
  let steps = 0;
  let depth = 0;

  const runtime = (line, message) => new LangError('runtime', line, message, output);
  const tick = (line) => {
    if (++steps > maxSteps) throw new LangError('limit', line ?? 0, 'Step limit exceeded', output);
  };

  const globals = new Environment();
  const define = (name, arity, fn) => globals.vars.set(name, new Native(name, arity, fn));
  define('len', 1, (line, [x]) => {
    if (typeof x === 'string' || Array.isArray(x)) return x.length;
    throw runtime(line, 'len() expects a string or list');
  });
  define('push', 2, (line, [list, v]) => {
    if (!Array.isArray(list)) throw runtime(line, 'push() expects a list');
    list.push(v);
    return null;
  });
  define('pop', 1, (line, [list]) => {
    if (!Array.isArray(list)) throw runtime(line, 'pop() expects a list');
    if (list.length === 0) throw runtime(line, 'pop() from an empty list');
    return list.pop();
  });
  define('str', 1, (line, [x]) => stringify(x));
  define('num', 1, (line, [s]) => {
    if (typeof s !== 'string') throw runtime(line, 'num() expects a string');
    return s.trim() !== '' && Number.isFinite(Number(s)) ? Number(s) : null;
  });
  define('type', 1, (line, [x]) => typeOf(x));

  const truthy = (v) => v !== null && v !== false;
  const equal = (a, b) => a === b;

  function numbers(line, a, b) {
    if (typeof a !== 'number' || typeof b !== 'number') throw runtime(line, 'Operands must be numbers');
  }

  function callValue(callee, args, line) {
    if (callee instanceof Native) {
      if (args.length !== callee.arity) throw runtime(line, `Expected ${callee.arity} arguments but got ${args.length}`);
      return callee.fn(line, args);
    }
    if (!(callee instanceof LangFunction)) throw runtime(line, 'Can only call functions');
    if (args.length !== callee.decl.params.length) throw runtime(line, `Expected ${callee.decl.params.length} arguments but got ${args.length}`);
    if (++depth > maxDepth) throw new LangError('limit', line, 'Call depth exceeded', output);
    const env = new Environment(callee.closure);
    callee.decl.params.forEach((p, i) => env.vars.set(p, args[i]));
    try {
      executeBlock(callee.decl.body, env);
      return null;
    } catch (signal) {
      if (signal instanceof ReturnSignal) return signal.value;
      throw signal;
    } finally {
      depth--;
    }
  }

  function evaluate(node, env) {
    tick(node.line);
    switch (node.type) {
      case 'Literal': return node.value;
      case 'List': return node.items.map((n) => evaluate(n, env));
      case 'Variable': {
        const scope = env.lookup(node.name);
        if (!scope) throw runtime(node.line, `Undefined variable '${node.name}'`);
        return scope.vars.get(node.name);
      }
      case 'Assign': {
        const value = evaluate(node.value, env);
        const scope = env.lookup(node.name);
        if (!scope) throw runtime(node.line, `Undefined variable '${node.name}'`);
        scope.vars.set(node.name, value);
        return value;
      }
      case 'Unary': {
        const v = evaluate(node.operand, env);
        if (node.op === 'BANG') return !truthy(v);
        if (typeof v !== 'number') throw runtime(node.line, 'Operand must be a number');
        return -v;
      }
      case 'Logical': {
        const left = evaluate(node.left, env);
        if (node.op === 'OR' ? truthy(left) : !truthy(left)) return left;
        return evaluate(node.right, env);
      }
      case 'Binary': {
        const a = evaluate(node.left, env);
        const b = evaluate(node.right, env);
        switch (node.op) {
          case 'PLUS':
            if (typeof a === 'number' && typeof b === 'number') return a + b;
            if (typeof a === 'string' && typeof b === 'string') return a + b;
            throw runtime(node.line, 'Operands must be two numbers or two strings');
          case 'MINUS': numbers(node.line, a, b); return a - b;
          case 'STAR': numbers(node.line, a, b); return a * b;
          case 'SLASH': numbers(node.line, a, b); if (b === 0) throw runtime(node.line, 'Division by zero'); return a / b;
          case 'PERCENT': numbers(node.line, a, b); if (b === 0) throw runtime(node.line, 'Division by zero'); return a % b;
          case 'EQUAL_EQUAL': return equal(a, b);
          case 'BANG_EQUAL': return !equal(a, b);
          default: {
            if (!((typeof a === 'number' && typeof b === 'number') || (typeof a === 'string' && typeof b === 'string'))) {
              throw runtime(node.line, 'Operands must be two numbers or two strings');
            }
            if (node.op === 'GREATER') return a > b;
            if (node.op === 'GREATER_EQUAL') return a >= b;
            if (node.op === 'LESS') return a < b;
            return a <= b;
          }
        }
      }
      case 'Call': {
        const callee = evaluate(node.callee, env);
        const args = node.args.map((a) => evaluate(a, env));
        return callValue(callee, args, node.line);
      }
      case 'Index': {
        const target = evaluate(node.target, env);
        const index = evaluate(node.index, env);
        checkIndex(node.line, target, index);
        return target[index];
      }
      case 'SetIndex': {
        const target = evaluate(node.target, env);
        const index = evaluate(node.index, env);
        if (!Array.isArray(target)) throw runtime(node.line, 'Only lists support index assignment');
        checkIndex(node.line, target, index);
        const value = evaluate(node.value, env);
        target[index] = value;
        return value;
      }
      default:
        throw new Error(`unknown expression ${node.type}`);
    }
  }

  function checkIndex(line, target, index) {
    if (typeof target !== 'string' && !Array.isArray(target)) throw runtime(line, 'Only lists and strings can be indexed');
    if (!Number.isInteger(index)) throw runtime(line, 'Index must be an integer');
    if (index < 0 || index >= target.length) throw runtime(line, `Index ${index} out of range`);
  }

  function execute(node, env) {
    tick(node.line);
    switch (node.type) {
      case 'Expr': evaluate(node.expr, env); return;
      case 'Print': output.push(stringify(evaluate(node.value, env))); return;
      case 'Var': env.vars.set(node.name, node.init ? evaluate(node.init, env) : null); return;
      case 'Fun': env.vars.set(node.name, new LangFunction(node, env)); return;
      case 'Block': executeBlock(node.body, new Environment(env)); return;
      case 'If':
        if (truthy(evaluate(node.cond, env))) execute(node.then, env);
        else if (node.otherwise) execute(node.otherwise, env);
        return;
      case 'While':
        while (truthy(evaluate(node.cond, env))) execute(node.body, env);
        return;
      case 'Return': throw new ReturnSignal(node.value ? evaluate(node.value, env) : null);
      default:
        throw new Error(`unknown statement ${node.type}`);
    }
  }

  function executeBlock(statements, env) {
    for (const s of statements) execute(s, env);
  }

  executeBlock(program, globals);
  return { output };
}
