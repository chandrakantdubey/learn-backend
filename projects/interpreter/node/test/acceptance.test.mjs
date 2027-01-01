import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../../tools/project.mjs';
const { LangError, tokenize, run } = await loadProject(import.meta.url);

const out = (src, options) => run(src, options).output;
const fails = (src, kind, line, pattern, options) => {
  assert.throws(() => run(src, options), (e) => {
    assert.ok(e instanceof LangError, `expected LangError, got ${e?.constructor?.name}: ${e?.message}`);
    assert.equal(e.kind, kind, e.message);
    if (line !== undefined) assert.equal(e.line, line, e.message);
    if (pattern) assert.match(e.message, pattern);
    return true;
  });
};

// ---------------------------------------------------------------- tokenizer

test('tokenize: a small program', () => {
  const tokens = tokenize('var x = 12.5; // note\nprint x >= "a\\n";');
  assert.deepEqual(tokens.map((t) => t.type), ['VAR', 'IDENTIFIER', 'EQUAL', 'NUMBER', 'SEMICOLON', 'PRINT', 'IDENTIFIER', 'GREATER_EQUAL', 'STRING', 'SEMICOLON', 'EOF']);
  assert.equal(tokens[3].literal, 12.5);
  assert.equal(tokens[8].literal, 'a\n');
  assert.deepEqual(tokens.map((t) => t.line), [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2]);
  assert.equal(tokens[1].lexeme, 'x');
});

test('tokenize: operators and keywords', () => {
  const types = tokenize('! != = == < <= > >= + - * / % ( ) { } [ ] , ; and or if else while for return true false nil fun').map((t) => t.type);
  assert.deepEqual(types, ['BANG', 'BANG_EQUAL', 'EQUAL', 'EQUAL_EQUAL', 'LESS', 'LESS_EQUAL', 'GREATER', 'GREATER_EQUAL', 'PLUS', 'MINUS', 'STAR', 'SLASH', 'PERCENT', 'LEFT_PAREN', 'RIGHT_PAREN', 'LEFT_BRACE', 'RIGHT_BRACE', 'LEFT_BRACKET', 'RIGHT_BRACKET', 'COMMA', 'SEMICOLON', 'AND', 'OR', 'IF', 'ELSE', 'WHILE', 'FOR', 'RETURN', 'TRUE', 'FALSE', 'NIL', 'FUN', 'EOF']);
});

test('tokenize: identifiers that merely start with keywords, numbers, multi-line strings', () => {
  const tokens = tokenize('variable format 007 3.14 "two\nlines" nilly');
  assert.deepEqual(tokens.map((t) => t.type), ['IDENTIFIER', 'IDENTIFIER', 'NUMBER', 'NUMBER', 'STRING', 'IDENTIFIER', 'EOF']);
  assert.equal(tokens[2].literal, 7);
  assert.equal(tokens[4].literal, 'two\nlines');
  assert.equal(tokens[5].line, 2);
});

test('tokenize: lexical errors', () => {
  assert.throws(() => tokenize('var a = @;'), (e) => e instanceof LangError && e.kind === 'syntax' && e.line === 1);
  assert.throws(() => tokenize('\n\nprint "never closed;'), (e) => e instanceof LangError && e.kind === 'syntax' && e.line === 3);
  assert.deepEqual(tokenize('').map((t) => t.type), ['EOF']);
  assert.deepEqual(tokenize('// only a comment').map((t) => t.type), ['EOF']);
});

// ---------------------------------------------------------------- expressions

test('arithmetic and precedence', () => {
  assert.deepEqual(out('print 1 + 2 * 3; print (1 + 2) * 3; print 10 / 4; print 7 % 3; print -2 * -3; print 2 - 3 - 4; print 100 / 10 / 5;'), ['7', '9', '2.5', '1', '6', '-5', '2']);
  assert.deepEqual(out('print 0.1 + 0.2 == 0.3;'), ['false']);
});

test('strings and escapes', () => {
  assert.deepEqual(out('print "a" + "b"; print "tab\\there"; print "q\\"uote"; print "line1\nline2";'), ['ab', 'tab\there', 'q"uote', 'line1\nline2']);
});

test('comparison and equality', () => {
  assert.deepEqual(out('print 1 < 2; print 2 <= 2; print "a" < "b"; print 3 > 4; print nil == nil; print 1 == "1"; print "x" == "x"; print true != false; print nil == false;'), ['true', 'true', 'true', 'false', 'true', 'false', 'true', 'true', 'false']);
  assert.deepEqual(out('var a = [1]; var b = [1]; print a == a; print a == b;'), ['true', 'false']);
});

test('truthiness: only nil and false are falsy', () => {
  assert.deepEqual(out('print !nil; print !false; print !0; print !""; print ![]; print !!"x";'), ['true', 'true', 'false', 'false', 'false', 'true']);
});

test('and / or short-circuit and return the deciding operand', () => {
  assert.deepEqual(out('print nil or "default"; print 1 or 2; print 1 and 2; print nil and 2; print false or false;'), ['default', '1', '2', 'nil', 'false']);
  assert.deepEqual(out('fun boom() { print "evaluated"; return true; } print false and boom(); print true or boom();'), ['false', 'true']);
});

test('assignment is an expression and right associative', () => {
  assert.deepEqual(out('var a; var b; a = b = 3; print a; print b; print (a = 5) + 1;'), ['3', '3', '6']);
});

// ---------------------------------------------------------------- statements

test('variables, defaults and reassignment', () => {
  assert.deepEqual(out('var a = 1; a = a + 1; print a; var b; print b; var a = 10; print a;'), ['2', 'nil', '10']);
});

test('if / else, including dangling else binding to the nearest if', () => {
  assert.deepEqual(out('if (1 < 2) print "yes"; else print "no"; if (nil) print "x"; else print "else";'), ['yes', 'else']);
  assert.deepEqual(out('if (true) if (false) print "a"; else print "b";'), ['b']);
});

test('while and for loops, with scoped loop variables', () => {
  assert.deepEqual(out('var i = 0; var s = 0; while (i < 5) { i = i + 1; s = s + i; } print s;'), ['15']);
  assert.deepEqual(out('var s = 0; for (var i = 1; i <= 10; i = i + 1) s = s + i; print s;'), ['55']);
  assert.deepEqual(out('var i = "outer"; for (var i = 0; i < 2; i = i + 1) print i; print i;'), ['0', '1', 'outer']);
  assert.deepEqual(out('var n = 0; for (; n < 99;) { n = n + 1; if (n == 3) { print n; n = 99; } }'), ['3']);
});

test('block scoping and shadowing', () => {
  assert.deepEqual(out('var a = "global"; { var a = "inner"; print a; } print a; { a = "changed"; } print a;'), ['inner', 'global', 'changed']);
});

// ---------------------------------------------------------------- functions

test('functions, parameters, recursion', () => {
  assert.deepEqual(out('fun add(a, b) { return a + b; } print add(2, 3); fun fib(n) { if (n < 2) return n; return fib(n - 1) + fib(n - 2); } print fib(15);'), ['5', '610']);
});

test('functions without return give nil; bare return gives nil; early return from loops', () => {
  assert.deepEqual(out('fun a() {} print a(); fun b() { return; } print b(); fun c() { for (var i = 0; i < 10; i = i + 1) { if (i == 3) return i; } } print c();'), ['nil', 'nil', '3']);
});

test('first-class functions and higher-order functions', () => {
  assert.deepEqual(out('fun sq(n) { return n * n; } fun apply(f, x) { return f(x); } print apply(sq, 7); var g = sq; print g(3); print sq;'), ['49', '9', '<fn sq>']);
  assert.deepEqual(out('fun compose(f, g) { fun h(x) { return f(g(x)); } return h; } fun inc(x) { return x + 1; } fun dbl(x) { return x * 2; } print compose(inc, dbl)(5);'), ['11']);
});

test('closures keep their own state', () => {
  const src = `
    fun makeCounter() { var n = 0; fun next() { n = n + 1; return n; } return next; }
    var a = makeCounter(); var b = makeCounter();
    a(); a();
    print a(); print b();`;
  assert.deepEqual(out(src), ['3', '1']);
});

test('closures capture variables, not values', () => {
  assert.deepEqual(out('var f; { var x = 1; fun g() { return x; } f = g; x = 2; } print f();'), ['2']);
  const loop = `
    var fns = [];
    for (var i = 0; i < 3; i = i + 1) { var j = i; fun f() { return j; } push(fns, f); }
    print fns[0](); print fns[2]();`;
  assert.deepEqual(out(loop), ['0', '2']);
});

test('a function sees globals defined after it, and nested definitions', () => {
  assert.deepEqual(out('fun f() { return later; } var later = "ok"; print f();'), ['ok']);
  assert.deepEqual(out('fun outer() { fun inner() { return "deep"; } return inner(); } print outer();'), ['deep']);
});

// ---------------------------------------------------------------- lists, strings, builtins

test('lists: literals, indexing, assignment, push, pop, len', () => {
  assert.deepEqual(out('var xs = [1, 2, 3]; push(xs, 4); print len(xs); print xs[0] + xs[3]; xs[1] = 20; print xs; print pop(xs); print xs; print [];'), ['4', '5', '[1, 20, 3, 4]', '4', '[1, 20, 3]', '[]']);
  assert.deepEqual(out('print ["a", 1, nil, true, [2]];'), ['["a", 1, nil, true, [2]]']);
  assert.deepEqual(out('var m = [[1, 2], [3, 4]]; m[1][0] = 9; print m;'), ['[[1, 2], [9, 4]]']);
});

test('lists are references', () => {
  assert.deepEqual(out('var a = [1]; var b = a; push(b, 2); print a; fun grow(l) { push(l, 3); } grow(a); print len(b);'), ['[1, 2]', '3']);
});

test('strings: len, indexing, str, num, type', () => {
  assert.deepEqual(out('print len("hello"); print "hello"[1]; print str(12.5) + "!"; print str(nil); print str([1, "a"]); print num("42") + 1; print num("x"); print num(" 7 "); print num("");'), ['5', 'e', '12.5!', 'nil', '[1, "a"]', '43', 'nil', '7', 'nil']);
  assert.deepEqual(out('print type(1); print type("s"); print type(true); print type(nil); print type([]); fun f() {} print type(f); print type(len);'), ['number', 'string', 'bool', 'nil', 'list', 'function', 'function']);
});

test('number formatting', () => {
  assert.deepEqual(out('print 3; print 3.0; print 2.50; print 1 / 3; print -0; print 10 / 2; print 1000000 * 1000000;'), ['3', '3', '2.5', '0.3333333333333333', '0', '5', '1000000000000']);
});

// ---------------------------------------------------------------- real programs

test('fizzbuzz', () => {
  const src = `
    for (var i = 1; i <= 15; i = i + 1) {
      if (i % 15 == 0) print "FizzBuzz";
      else if (i % 3 == 0) print "Fizz";
      else if (i % 5 == 0) print "Buzz";
      else print i;
    }`;
  assert.deepEqual(out(src), ['1', '2', 'Fizz', '4', 'Buzz', 'Fizz', '7', '8', 'Fizz', 'Buzz', '11', 'Fizz', '13', '14', 'FizzBuzz']);
});

test('bubble sort on a list', () => {
  const src = `
    fun sort(xs) {
      var n = len(xs);
      for (var i = 0; i < n; i = i + 1) {
        for (var j = 0; j < n - i - 1; j = j + 1) {
          if (xs[j] > xs[j + 1]) { var t = xs[j]; xs[j] = xs[j + 1]; xs[j + 1] = t; }
        }
      }
      return xs;
    }
    print sort([5, 2, 9, 1, 5, 6, -3]);`;
  assert.deepEqual(out(src), ['[-3, 1, 2, 5, 5, 6, 9]']);
});

test('sieve of Eratosthenes and gcd', () => {
  const src = `
    fun primes(limit) {
      var flags = [];
      for (var i = 0; i <= limit; i = i + 1) push(flags, true);
      var found = [];
      for (var p = 2; p <= limit; p = p + 1) {
        if (flags[p]) { push(found, p); for (var m = p * p; m <= limit; m = m + p) flags[m] = false; }
      }
      return found;
    }
    print primes(30);
    fun gcd(a, b) { if (b == 0) return a; return gcd(b, a % b); }
    print gcd(48, 18);`;
  assert.deepEqual(out(src), ['[2, 3, 5, 7, 11, 13, 17, 19, 23, 29]', '6']);
});

test('string building and join', () => {
  const src = `
    fun join(xs, sep) { var s = ""; for (var i = 0; i < len(xs); i = i + 1) { if (i > 0) s = s + sep; s = s + str(xs[i]); } return s; }
    print join([1, 2, 3], ", ");`;
  assert.deepEqual(out(src), ['1, 2, 3']);
});

test('comments and whitespace are ignored', () => {
  assert.deepEqual(out('// leading\nprint 1; // trailing\n\n\t print 2;   \r\n// end'), ['1', '2']);
});

// ---------------------------------------------------------------- errors

test('runtime errors carry kind, line and the output printed so far', () => {
  assert.throws(() => run('print 1;\nprint 2;\nprint 1 + "a";\nprint 3;'), (e) => {
    assert.ok(e instanceof LangError);
    assert.equal(e.kind, 'runtime');
    assert.equal(e.line, 3);
    assert.deepEqual(e.output, ['1', '2']);
    assert.match(e.message, /Operands must/);
    return true;
  });
});

test('runtime error catalogue', () => {
  fails('print x;', 'runtime', 1, /Undefined variable/);
  fails('\n\nx = 1;', 'runtime', 3, /Undefined variable/);
  fails('print 1 / 0;', 'runtime', 1, /Division by zero/);
  fails('print 5 % 0;', 'runtime', 1, /Division by zero/);
  fails('var a = "s"; a();', 'runtime', 1, /Can only call functions/);
  fails('fun f(a, b) {} f(1);', 'runtime', 1, /Expected 2 arguments but got 1/);
  fails('print len();', 'runtime', 1, /Expected 1 arguments but got 0/);
  fails('print [1, 2][5];', 'runtime', 1, /out of range/);
  fails('print [1][-1];', 'runtime', 1, /out of range/);
  fails('print [1][0.5];', 'runtime', 1, /integer/);
  fails('var x = 5; x[0] = 1;', 'runtime', 1, /list/);
  fails('print "a" - 1;', 'runtime', 1, /Operands must/);
  fails('print -"a";', 'runtime', 1, /Operand must/);
  fails('print 1 < "a";', 'runtime', 1, /Operands must/);
  fails('print nil + nil;', 'runtime', 1, /Operands must/);
  fails('pop([]);', 'runtime', 1, /empty/);
  fails('push(1, 2);', 'runtime', 1, /list/);
  fails('print len(5);', 'runtime', 1, /string or list/);
  fails('fun f() { return g(); }\nfun g() { return 1 / 0; }\nf();', 'runtime', 2, /Division by zero/);
});

test('syntax errors are reported before anything runs', () => {
  for (const [src, line] of [
    ['print "before"; print 1 +;', 1],
    ['print "before";\nvar = 5;', 2],
    ['print 1', 1],
    ['print (1 + 2;', 1],
    ['{ print 1;', 1],
    ['print 1;\n1 = 2;', 2],
    ['fun f( { }', 1],
    ['if 1 print 2;', 1],
    ['return 5;', 1],
    ['print @;', 1],
    ['print "oops;', 1],
    ['[1, 2;', 1],
  ]) {
    assert.throws(() => run(src), (e) => {
      assert.ok(e instanceof LangError, src);
      assert.equal(e.kind, 'syntax', src);
      assert.equal(e.line, line, `${JSON.stringify(src)}: ${e.message}`);
      assert.deepEqual(e.output, [], 'nothing may run when the program does not parse');
      return true;
    });
  }
});

// ---------------------------------------------------------------- sandboxing

test('infinite loops hit the step limit', () => {
  fails('while (true) {}', 'limit', undefined, undefined, { maxSteps: 10_000 });
  fails('for (;;) { var x = 1; }', 'limit', undefined, undefined, { maxSteps: 10_000 });
  assert.throws(() => run('var i = 0; while (true) { i = i + 1; print i; }', { maxSteps: 500 }), (e) => e.kind === 'limit' && e.output.length > 0 && e.output.length < 500);
});

test('runaway recursion hits the call-depth limit, not a JavaScript stack overflow', () => {
  fails('fun f() { return f(); } f();', 'limit', 1, undefined);
  fails('fun f(n) { return f(n + 1); } f(0);', 'limit', undefined, undefined, { maxDepth: 50 });
});

test('legitimate deep recursion within the limit works', () => {
  assert.deepEqual(out('fun sum(n) { if (n == 0) return 0; return n + sum(n - 1); } print sum(100);'), ['5050']);
  assert.deepEqual(out('fun sum(n) { if (n == 0) return 0; return n + sum(n - 1); } print sum(500);', { maxDepth: 1000 }), ['125250']);
});

test('a loop of a few thousand iterations fits the default budget', () => {
  assert.deepEqual(out('var s = 0; for (var i = 0; i < 5000; i = i + 1) s = s + i; print s;'), ['12497500']);
});

test('scripts cannot reach JavaScript internals', () => {
  fails('print constructor;', 'runtime', 1, /Undefined variable/);
  fails('print __proto__;', 'runtime', 1, /Undefined variable/);
  fails('var toString = 1; print toString; print hasOwnProperty;', 'runtime', 1, /Undefined variable/);
});
