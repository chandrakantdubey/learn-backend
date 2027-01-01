import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { authorize, getDocumentFor, listDocumentsFor } = await load(import.meta.url);

const viewer = { id: 1, role: 'viewer', orgId: 'acme' };
const editor = { id: 2, role: 'editor', orgId: 'acme' };
const editor2 = { id: 3, role: 'editor', orgId: 'acme' };
const admin = { id: 4, role: 'admin', orgId: 'acme' };
const outsiderAdmin = { id: 5, role: 'admin', orgId: 'globex' };

const draft = { id: 'd1', ownerId: 2, orgId: 'acme', status: 'draft' };
const published = { id: 'd2', ownerId: 2, orgId: 'acme', status: 'published' };
const foreign = { id: 'd3', ownerId: 9, orgId: 'globex', status: 'draft' };

const matrix = [
  // user, action, resource, expected
  [viewer, 'read', draft, true], [viewer, 'create', draft, false], [viewer, 'update', draft, false], [viewer, 'delete', draft, false], [viewer, 'publish', draft, false],
  [editor, 'read', draft, true], [editor, 'create', draft, true], [editor, 'update', draft, true], [editor, 'delete', draft, true], [editor, 'publish', draft, false],
  [editor, 'update', published, false], [editor, 'delete', published, true], [editor, 'read', published, true],
  [editor2, 'update', draft, false], [editor2, 'delete', draft, false], [editor2, 'read', draft, true],
  [admin, 'read', draft, true], [admin, 'create', draft, true], [admin, 'update', published, true], [admin, 'delete', draft, true], [admin, 'publish', draft, true],
  [outsiderAdmin, 'read', draft, false], [outsiderAdmin, 'delete', draft, false], [outsiderAdmin, 'publish', draft, false], [outsiderAdmin, 'create', draft, false],
  [admin, 'read', foreign, false],
  [admin, 'launch-missiles', draft, false], [editor, 'teleport', draft, false],
  [{ id: 6, role: 'intern', orgId: 'acme' }, 'read', draft, false],
  [{ id: 7, orgId: 'acme' }, 'read', draft, false],
  [null, 'read', draft, false], [undefined, 'read', draft, false],
];

for (const [user, action, resource, expected] of matrix) {
  const who = user ? `${user.role ?? 'norole'}#${user.id}@${user.orgId}` : String(user);
  test(`${who} ${action} ${resource.id} -> ${expected ? 'allow' : 'deny'}`, () => {
    const result = authorize(user, action, resource);
    assert.equal(result.allowed, expected);
    assert.equal(typeof result.reason, 'string');
    assert.ok(result.reason.length > 0);
  });
}

test('a user without orgId never matches a resource without orgId', () => {
  assert.equal(authorize({ id: 1, role: 'admin' }, 'read', { id: 'x', ownerId: 1 }).allowed, false);
});

test('getDocumentFor hides other tenants (404) and forbids within tenant (403)', () => {
  const docs = [draft, published, foreign];
  assert.deepEqual(getDocumentFor(viewer, docs, 'd1'), { status: 200, doc: draft });
  assert.deepEqual(getDocumentFor(viewer, docs, 'd3'), { status: 404 });
  assert.deepEqual(getDocumentFor(admin, docs, 'd3'), { status: 404 });
  assert.deepEqual(getDocumentFor(viewer, docs, 'nope'), { status: 404 });
  assert.deepEqual(getDocumentFor(null, docs, 'd1'), { status: 404 });
  assert.deepEqual(getDocumentFor(viewer, docs, 'd1', 'update'), { status: 403 });
  assert.deepEqual(getDocumentFor(editor, docs, 'd1', 'update'), { status: 200, doc: draft });
  assert.deepEqual(getDocumentFor(editor, docs, 'd2', 'update'), { status: 403 });
});

test('listDocumentsFor is tenant scoped', () => {
  const docs = [draft, published, foreign];
  assert.deepEqual(listDocumentsFor(viewer, docs).map((d) => d.id), ['d1', 'd2']);
  assert.deepEqual(listDocumentsFor(outsiderAdmin, docs).map((d) => d.id), ['d3']);
  assert.deepEqual(listDocumentsFor(null, docs), []);
});
