import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { parseAccept, negotiate, etagFor, isNotModified, isPreconditionMet, cacheControl } = await load(import.meta.url);

test('parseAccept sorts by q, then specificity, then order', () => {
  assert.deepEqual(parseAccept('text/*, */*;q=0.1, application/json;q=0.9, text/html'), [
    { type: 'text/html', q: 1 },
    { type: 'text/*', q: 1 },
    { type: 'application/json', q: 0.9 },
    { type: '*/*', q: 0.1 },
  ]);
});

test('parseAccept defaults and tolerates bad q values', () => {
  assert.deepEqual(parseAccept(undefined), [{ type: '*/*', q: 1 }]);
  assert.deepEqual(parseAccept('  '), [{ type: '*/*', q: 1 }]);
  assert.deepEqual(parseAccept('a/b;q=abc'), [{ type: 'a/b', q: 1 }]);
  assert.deepEqual(parseAccept('a/b;q=7, c/d;q=-1'), [{ type: 'a/b', q: 1 }, { type: 'c/d', q: 0 }]);
});

test('negotiate picks the highest q among available', () => {
  assert.equal(negotiate('application/json;q=0.5, text/html', ['application/json', 'text/html']), 'text/html');
  assert.equal(negotiate('application/json', ['text/html', 'application/json']), 'application/json');
});

test('negotiate uses wildcards and respects server order on ties', () => {
  assert.equal(negotiate('*/*', ['application/json', 'text/html']), 'application/json');
  assert.equal(negotiate('text/*', ['application/json', 'text/csv']), 'text/csv');
  assert.equal(negotiate(undefined, ['application/json']), 'application/json');
});

test('negotiate returns null when nothing is acceptable', () => {
  assert.equal(negotiate('image/png', ['application/json']), null);
});

test('q=0 excludes a type even when a wildcard would allow it', () => {
  assert.equal(negotiate('*/*, application/json;q=0', ['application/json', 'text/html']), 'text/html');
  assert.equal(negotiate('application/json;q=0', ['application/json']), null);
});

test('most specific range decides the effective q', () => {
  assert.equal(negotiate('text/*;q=0.2, text/html;q=0.8, application/json;q=0.5', ['text/csv', 'text/html', 'application/json']), 'text/html');
});

test('etagFor is deterministic, quoted and sensitive to content', () => {
  const a = etagFor('hello');
  assert.match(a, /^"[A-Za-z0-9_-]{22}"$/);
  assert.equal(etagFor('hello'), a);
  assert.notEqual(etagFor('hello!'), a);
  assert.equal(etagFor('hello', { weak: true }), `W/${a}`);
});

test('isNotModified: exact, list, weak vs strong, star, absent', () => {
  const tag = '"abc"';
  assert.equal(isNotModified('"abc"', tag), true);
  assert.equal(isNotModified('"x", "abc"', tag), true);
  assert.equal(isNotModified('W/"abc"', tag), true);
  assert.equal(isNotModified('"abc"', 'W/"abc"'), true);
  assert.equal(isNotModified('*', tag), true);
  assert.equal(isNotModified('"nope"', tag), false);
  assert.equal(isNotModified(undefined, tag), false);
  assert.equal(isNotModified('', tag), false);
});

test('isPreconditionMet: strong comparison only', () => {
  assert.equal(isPreconditionMet(undefined, '"abc"'), true);
  assert.equal(isPreconditionMet('"abc"', '"abc"'), true);
  assert.equal(isPreconditionMet('"x", "abc"', '"abc"'), true);
  assert.equal(isPreconditionMet('*', '"abc"'), true);
  assert.equal(isPreconditionMet('"old"', '"abc"'), false);
  assert.equal(isPreconditionMet('W/"abc"', '"abc"'), false);
  assert.equal(isPreconditionMet('W/"abc"', 'W/"abc"'), false);
});

test('cacheControl builds directives in a fixed order', () => {
  assert.equal(cacheControl({ noStore: true, maxAge: 60 }), 'no-store');
  assert.equal(cacheControl({ scope: 'public', maxAge: 31536000, immutable: true }), 'public, max-age=31536000, immutable');
  assert.equal(cacheControl({ scope: 'private', noCache: true }), 'private, no-cache');
  assert.equal(cacheControl({ immutable: true, staleWhileRevalidate: 30, maxAge: 10, scope: 'public' }), 'public, max-age=10, stale-while-revalidate=30, immutable');
  assert.equal(cacheControl({ maxAge: 0 }), 'max-age=0');
});
