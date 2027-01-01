import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { CursorError, paginateOffset, encodeCursor, decodeCursor, paginateCursor } = await load(import.meta.url);

const rows = (n, start = 1) => Array.from({ length: n }, (_, i) => ({ id: start + i }));

test('offset: first, middle and last pages', () => {
  const items = rows(45);
  assert.deepEqual(paginateOffset(items, { page: 1, pageSize: 20 }).data.map((r) => r.id).slice(0, 2), [1, 2]);
  const last = paginateOffset(items, { page: 3, pageSize: 20 });
  assert.equal(last.data.length, 5);
  assert.deepEqual({ ...last, data: undefined }, { data: undefined, page: 3, pageSize: 20, total: 45, totalPages: 3 });
});

test('offset: defaults, past-the-end and empty', () => {
  assert.equal(paginateOffset(rows(5)).pageSize, 20);
  assert.deepEqual(paginateOffset(rows(5), { page: 9 }).data, []);
  const empty = paginateOffset([], {});
  assert.equal(empty.totalPages, 0);
  assert.equal(empty.total, 0);
});

test('offset: validates page and pageSize', () => {
  for (const bad of [{ page: 0 }, { page: 1.5 }, { page: -1 }, { pageSize: 0 }, { pageSize: 101 }, { pageSize: '10' }, { page: NaN }]) {
    assert.throws(() => paginateOffset(rows(3), bad), RangeError, JSON.stringify(bad));
  }
  assert.doesNotThrow(() => paginateOffset(rows(3), { pageSize: 5, maxPageSize: 5 }));
  assert.throws(() => paginateOffset(rows(3), { pageSize: 6, maxPageSize: 5 }), RangeError);
});

test('cursor encoding is opaque base64url JSON and round-trips', () => {
  const c = encodeCursor(42);
  assert.match(c, /^[A-Za-z0-9_-]+$/);
  assert.equal(c, Buffer.from('{"id":42}').toString('base64url'));
  assert.equal(decodeCursor(c), 42);
});

test('decodeCursor rejects garbage and wrong shapes', () => {
  const b64 = (v) => Buffer.from(v).toString('base64url');
  for (const bad of ['', '***', 'not-json', b64('{"id":"7"}'), b64('{"id":null}'), b64('[1]'), b64('null'), b64('{}'), b64('{"id":1e999}'), 123, undefined]) {
    assert.throws(() => decodeCursor(bad), CursorError, String(bad));
  }
});

test('cursor: walks all pages with no gaps or repeats', () => {
  const items = rows(23);
  const seen = [];
  let after;
  let pages = 0;
  do {
    const page = paginateCursor(items, { after, limit: 10 });
    seen.push(...page.data.map((r) => r.id));
    after = page.nextCursor ?? undefined;
    pages++;
  } while (after);
  assert.deepEqual(seen, items.map((r) => r.id));
  assert.equal(pages, 3);
});

test('cursor: an exact multiple does not produce a trailing empty page', () => {
  const page = paginateCursor(rows(20), { limit: 10, after: encodeCursor(10) });
  assert.equal(page.data.length, 10);
  assert.equal(page.nextCursor, null);
});

test('cursor: rows inserted before the cursor do not shift the next page', () => {
  const items = rows(30, 100);
  const first = paginateCursor(items, { limit: 5 });
  const withInserts = [{ id: 1 }, { id: 2 }, ...items];
  const second = paginateCursor(withInserts, { limit: 5, after: first.nextCursor });
  assert.deepEqual(second.data.map((r) => r.id), [105, 106, 107, 108, 109]);
});

test('cursor: ids need not be contiguous and a deleted anchor row is fine', () => {
  const items = [{ id: 3 }, { id: 9 }, { id: 20 }];
  assert.deepEqual(paginateCursor(items, { after: encodeCursor(5) }).data.map((r) => r.id), [9, 20]);
});

test('cursor: validates limit and tampered cursors', () => {
  assert.throws(() => paginateCursor(rows(3), { limit: 0 }), RangeError);
  assert.throws(() => paginateCursor(rows(3), { limit: 101 }), RangeError);
  assert.throws(() => paginateCursor(rows(3), { after: 'garbage!' }), CursorError);
});
