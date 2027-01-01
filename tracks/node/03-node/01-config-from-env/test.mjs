import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { ConfigError, loadConfig } = await load(import.meta.url);

const schema = {
  PORT: { type: 'int', default: 3000, min: 1, max: 65535 },
  NODE_ENV: { type: 'enum', values: ['development', 'production', 'test'], default: 'development' },
  DATABASE_URL: { type: 'string', required: true, secret: true },
  DEBUG: { type: 'bool', default: false },
};

test('converts types and applies defaults', () => {
  const cfg = loadConfig({ DATABASE_URL: 'postgres://u:p@h/db', PORT: '8080', DEBUG: 'YES' }, schema);
  assert.deepEqual({ ...cfg }, { PORT: 8080, NODE_ENV: 'development', DATABASE_URL: 'postgres://u:p@h/db', DEBUG: true });
});

test('empty string behaves like missing', () => {
  const cfg = loadConfig({ DATABASE_URL: 'x', PORT: '' }, schema);
  assert.equal(cfg.PORT, 3000);
});

test('result is frozen', () => {
  const cfg = loadConfig({ DATABASE_URL: 'x' }, schema);
  assert.ok(Object.isFrozen(cfg));
});

test('boolean parsing', () => {
  const s = { F: { type: 'bool', default: true } };
  assert.equal(loadConfig({ F: '0' }, s).F, false);
  assert.equal(loadConfig({ F: 'False' }, s).F, false);
  assert.equal(loadConfig({ F: '1' }, s).F, true);
});

test('reports every problem in schema order, naming each key', () => {
  try {
    loadConfig({ PORT: '99999', NODE_ENV: 'staging', DEBUG: 'maybe' }, schema);
    assert.fail('should have thrown');
  } catch (err) {
    assert.ok(err instanceof ConfigError && err instanceof Error);
    assert.equal(err.name, 'ConfigError');
    assert.equal(err.problems.length, 4);
    assert.match(err.problems[0], /^PORT/);
    assert.match(err.problems[1], /^NODE_ENV/);
    assert.match(err.problems[2], /^DATABASE_URL/);
    assert.match(err.problems[3], /^DEBUG/);
  }
});

test('non-numeric ints are rejected (not NaN, not parseInt-prefix)', () => {
  for (const bad of ['abc', '12abc', '1.5', ' 8 ']) {
    assert.throws(() => loadConfig({ DATABASE_URL: 'x', PORT: bad }, schema), ConfigError, bad);
  }
});

test('secret values never appear in error text', () => {
  const s = { TOKEN: { type: 'enum', values: ['a'], secret: true } };
  try {
    loadConfig({ TOKEN: 'hunter2' }, s);
    assert.fail('should have thrown');
  } catch (err) {
    assert.doesNotMatch(err.message, /hunter2/);
    assert.doesNotMatch(err.problems.join(), /hunter2/);
  }
});
