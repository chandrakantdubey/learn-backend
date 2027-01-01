import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { loadProject } from '../../../../tools/project.mjs';
const { hashObject, initRepo, writeObject, readObject, writeTree, readTree, commit, readCommit, log, readFileAt, checkout } = await loadProject(import.meta.url);

const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const haveGit = spawnSync('git', ['--version']).status === 0;
const git = (dir, ...args) => execFileSync('git', [`--git-dir=${dir}`, ...args], { encoding: 'utf8' });

async function repo(t) {
  const dir = await mkdtemp(join(tmpdir(), 'minigit-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return { dir, repo: initRepo(join(dir, 'r.git')), gitDir: join(dir, 'r.git') };
}
const ada = { name: 'Ada Lovelace', email: 'ada@example.com' };

test('hashObject matches known Git hashes', () => {
  assert.equal(hashObject('blob', 'hello\n'), 'ce013625030ba8dba906f756967f9e9ca394464a');
  assert.equal(hashObject('blob', ''), 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
  assert.equal(hashObject('blob', Buffer.from('hello\n')), 'ce013625030ba8dba906f756967f9e9ca394464a');
  assert.equal(hashObject('tree', Buffer.alloc(0)), EMPTY_TREE);
  assert.equal(hashObject('blob', 'héllo'), createHash('sha1').update(Buffer.concat([Buffer.from('blob 6\0'), Buffer.from('héllo')])).digest('hex'));
});

test('initRepo creates the layout and is idempotent', async (t) => {
  const { gitDir } = await repo(t);
  assert.equal(await readFile(join(gitDir, 'HEAD'), 'utf8'), 'ref: refs/heads/main\n');
  assert.ok(existsSync(join(gitDir, 'objects')));
  assert.ok(existsSync(join(gitDir, 'refs/heads')));
  const r = initRepo(gitDir);
  writeObject(r, 'blob', 'keep me');
  initRepo(gitDir);
  assert.equal(readObject(r, hashObject('blob', 'keep me')).content.toString(), 'keep me');
});

test('writeObject stores a deflated "<type> <size>\\0<content>" under objects/xx/yyyy', async (t) => {
  const { repo: r, gitDir } = await repo(t);
  const sha = writeObject(r, 'blob', 'hello\n');
  assert.equal(sha, 'ce013625030ba8dba906f756967f9e9ca394464a');
  const file = join(gitDir, 'objects', 'ce', '013625030ba8dba906f756967f9e9ca394464a');
  assert.equal(inflateSync(await readFile(file)).toString(), 'blob 6\0hello\n');
  assert.equal(writeObject(r, 'blob', 'hello\n'), sha, 'writing twice is fine');
});

test('readObject round-trips binary content and rejects bad objects', async (t) => {
  const { repo: r, gitDir } = await repo(t);
  const bytes = Buffer.from([0, 1, 2, 255, 254, 0, 10]);
  const sha = writeObject(r, 'blob', bytes);
  const out = readObject(r, sha);
  assert.equal(out.type, 'blob');
  assert.ok(out.content.equals(bytes));
  assert.throws(() => readObject(r, 'a'.repeat(40)), /not found/);
  assert.throws(() => readObject(r, '../../etc/passwd'), /invalid object name/);

  // corrupt: valid zlib but wrong content for the name
  const { deflateSync } = await import('node:zlib');
  const path = join(gitDir, 'objects', sha.slice(0, 2), sha.slice(2));
  await rm(path, { force: true });
  await writeFile(path, deflateSync(Buffer.from('blob 3\0abc')));
  assert.throws(() => readObject(r, sha), /corrupt/);
  await writeFile(path, Buffer.from('not zlib at all'));
  assert.throws(() => readObject(r, sha), /corrupt/);
});

test('writeTree: empty tree, flat tree and executable mode', async (t) => {
  const { repo: r } = await repo(t);
  assert.equal(writeTree(r, {}), EMPTY_TREE);
  const sha = writeTree(r, { 'b.txt': 'b', 'a.txt': 'a', 'run.sh': { content: '#!/bin/sh\n', executable: true } });
  const entries = readTree(r, sha);
  assert.deepEqual(entries.map((e) => [e.mode, e.name]), [['100644', 'a.txt'], ['100644', 'b.txt'], ['100755', 'run.sh']]);
  assert.equal(entries[0].sha, hashObject('blob', 'a'));
});

test('writeTree: nested directories, mode 40000, and Git ordering of dirs vs files', async (t) => {
  const { repo: r } = await repo(t);
  const sha = writeTree(r, { 'a/x.txt': 'x', 'a.txt': 'file', 'a-b': 'dash', 'z/y/deep.txt': 'deep' });
  const entries = readTree(r, sha);
  // '-' (0x2d) < '.' (0x2e) < '/' (0x2f): a-b, a.txt, then the directory a (compared as "a/"), then z
  assert.deepEqual(entries.map((e) => [e.mode, e.name]), [['100644', 'a-b'], ['100644', 'a.txt'], ['40000', 'a'], ['40000', 'z']]);
  const sub = readTree(r, entries[2].sha);
  assert.deepEqual(sub.map((e) => e.name), ['x.txt']);
});

test('writeTree is deterministic regardless of input order', async (t) => {
  const { repo: r } = await repo(t);
  const a = writeTree(r, { 'x/1': '1', 'y': '2', 'x/2': '3' });
  const b = writeTree(r, { 'x/2': '3', 'x/1': '1', 'y': '2' });
  assert.equal(a, b);
});

test('writeTree rejects dangerous or ambiguous paths', async (t) => {
  const { repo: r } = await repo(t);
  for (const bad of ['', '/abs', '../escape', 'a/../b', 'a//b', './a', '.git/config', 'sub/.git/hooks/x', 'nul\0byte', 'trailing/']) {
    assert.throws(() => writeTree(r, { [bad]: 'x' }), Error, JSON.stringify(bad));
  }
  assert.throws(() => writeTree(r, { a: 'file', 'a/b': 'dir' }), /both a file and a directory/);
  assert.throws(() => writeTree(r, { 'a/b': 'dir', a: 'file' }), /both a file and a directory/);
});

test('commit: first commit has no parent and writes the exact Git text format', async (t) => {
  const { repo: r, gitDir } = await repo(t);
  const sha = commit(r, { files: { 'README.md': 'hi\n' }, message: 'Initial commit', author: ada, time: 1_700_000_000, timezone: '+0530' });
  const raw = readObject(r, sha);
  assert.equal(raw.type, 'commit');
  const tree = writeTree(r, { 'README.md': 'hi\n' });
  assert.equal(raw.content.toString(), `tree ${tree}\nauthor Ada Lovelace <ada@example.com> 1700000000 +0530\ncommitter Ada Lovelace <ada@example.com> 1700000000 +0530\n\nInitial commit\n`);
  assert.equal(await readFile(join(gitDir, 'refs/heads/main'), 'utf8'), `${sha}\n`);
});

test('commit: chains parents, keeps a trailing newline only once, supports other branches', async (t) => {
  const { repo: r } = await repo(t);
  const c1 = commit(r, { files: { a: '1' }, message: 'one\n', author: ada, time: 1 });
  const c2 = commit(r, { files: { a: '2' }, message: 'two\n\nbody text', author: ada, time: 2 });
  assert.equal(readCommit(r, c2).parents[0], c1);
  assert.equal(readCommit(r, c1).message, 'one\n');
  assert.equal(readCommit(r, c2).message, 'two\n\nbody text\n');
  const other = commit(r, { files: { b: 'x' }, message: 'feature', author: ada, time: 3, branch: 'feature/x' });
  assert.deepEqual(readCommit(r, other).parents, []);
  assert.deepEqual(log(r, 'feature/x').map((c) => c.sha), [other]);
});

test('commit validates identities and branch names', async (t) => {
  const { repo: r } = await repo(t);
  const base = { files: { a: '1' }, message: 'm', time: 1 };
  assert.throws(() => commit(r, { ...base, author: { name: 'A <b>', email: 'a@x' } }));
  assert.throws(() => commit(r, { ...base, author: { name: 'A', email: 'a@x\nparent deadbeef' } }));
  assert.throws(() => commit(r, { ...base, author: ada, branch: '../../outside' }));
  assert.throws(() => commit(r, { ...base, author: { name: '', email: 'a@x' } }));
});

test('readCommit parses every field', async (t) => {
  const { repo: r } = await repo(t);
  const c1 = commit(r, { files: { a: '1' }, message: 'first', author: ada, time: 100 });
  const c2 = commit(r, { files: { a: '2' }, message: 'second', author: { name: 'Bo Peep', email: 'bo@x.org' }, time: 200, timezone: '-0800' });
  const parsed = readCommit(r, c2);
  assert.deepEqual(parsed.parents, [c1]);
  assert.deepEqual(parsed.author, { name: 'Bo Peep', email: 'bo@x.org', time: 200, timezone: '-0800' });
  assert.deepEqual(parsed.committer, parsed.author);
  assert.equal(parsed.message, 'second\n');
  assert.equal(parsed.tree, writeTree(r, { a: '2' }));
});

test('log walks first parents newest first; unknown branches are empty', async (t) => {
  const { repo: r } = await repo(t);
  assert.deepEqual(log(r), []);
  const shas = [1, 2, 3].map((n) => commit(r, { files: { n: String(n) }, message: `commit ${n}`, author: ada, time: n }));
  const history = log(r);
  assert.deepEqual(history.map((c) => c.sha), [...shas].reverse());
  assert.deepEqual(history.map((c) => c.message), ['commit 3\n', 'commit 2\n', 'commit 1\n']);
  assert.deepEqual(log(r, 'nope'), []);
});

test('readFileAt and checkout restore any commit', async (t) => {
  const { dir, repo: r } = await repo(t);
  const c1 = commit(r, { files: { 'a.txt': 'v1', 'src/main.js': 'console.log(1)', 'bin/run': { content: '#!/bin/sh\n', executable: true } }, message: 'v1', author: ada, time: 1 });
  const c2 = commit(r, { files: { 'a.txt': 'v2', 'src/main.js': 'console.log(1)' }, message: 'v2', author: ada, time: 2 });
  assert.equal(readFileAt(r, c1, 'a.txt').toString(), 'v1');
  assert.equal(readFileAt(r, c2, 'a.txt').toString(), 'v2');
  assert.equal(readFileAt(r, c2, 'bin/run'), undefined);
  assert.equal(readFileAt(r, c1, 'src'), undefined);

  const out = join(dir, 'work');
  assert.deepEqual(checkout(r, c1, out), ['a.txt', 'bin/run', 'src/main.js']);
  assert.equal(await readFile(join(out, 'src/main.js'), 'utf8'), 'console.log(1)');
  assert.equal((await stat(join(out, 'bin/run'))).mode & 0o111, 0o111);
  assert.equal((await stat(join(out, 'a.txt'))).mode & 0o111, 0);
  const out2 = join(dir, 'work2');
  assert.deepEqual(checkout(r, c2, out2), ['a.txt', 'src/main.js']);
});

test('identical content is stored once across commits', async (t) => {
  const { repo: r, gitDir } = await repo(t);
  commit(r, { files: { a: 'same', b: 'same' }, message: 'm', author: ada, time: 1 });
  const sha = hashObject('blob', 'same');
  assert.ok(existsSync(join(gitDir, 'objects', sha.slice(0, 2), sha.slice(2))));
});

test('real git can read the repository', { skip: !haveGit && 'git is not installed' }, async (t) => {
  const { repo: r, gitDir } = await repo(t);
  commit(r, { files: { 'README.md': '# demo\n', 'src/app.js': 'export {}\n', 'tools/run.sh': { content: '#!/bin/sh\n', executable: true }, 'a.txt': 'x', 'a/b': 'y' }, message: 'First\n\nwith a body', author: ada, time: 1_700_000_000 });
  commit(r, { files: { 'README.md': '# demo v2\n', 'src/app.js': 'export {}\n' }, message: 'Second', author: ada, time: 1_700_000_100 });

  assert.doesNotThrow(() => git(gitDir, 'fsck', '--strict', '--no-dangling'));
  const lines = git(gitDir, 'log', '--format=%an|%ae|%at|%s', 'main').trim().split('\n');
  assert.deepEqual(lines, ['Ada Lovelace|ada@example.com|1700000100|Second', 'Ada Lovelace|ada@example.com|1700000000|First']);
  assert.equal(git(gitDir, 'show', 'main~1:README.md'), '# demo\n');
  assert.equal(git(gitDir, 'cat-file', '-t', 'main'), 'commit\n');
  const listing = git(gitDir, 'ls-tree', 'main~1').trim().split('\n').map((l) => l.split(/\s+/).filter((_, i) => i !== 2).join(' '));
  assert.deepEqual(listing, ['100644 blob README.md', '100644 blob a.txt', '040000 tree a', '040000 tree src', '040000 tree tools'].map((x) => x).filter(Boolean));
  assert.match(git(gitDir, 'ls-tree', '-r', 'main~1'), /100755 blob [0-9a-f]{40}\ttools\/run\.sh/);
  assert.equal(git(gitDir, 'rev-parse', 'main').trim(), log(r)[0].sha);
});
