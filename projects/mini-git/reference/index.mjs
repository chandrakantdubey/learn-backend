import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

const toBuffer = (c) => (Buffer.isBuffer(c) ? c : Buffer.from(c));
const frame = (type, content) => Buffer.concat([Buffer.from(`${type} ${content.length}\0`), content]);
const sha1 = (buf) => createHash('sha1').update(buf).digest('hex');

export function hashObject(type, content) {
  return sha1(frame(type, toBuffer(content)));
}

export function initRepo(dir) {
  mkdirSync(join(dir, 'objects'), { recursive: true });
  mkdirSync(join(dir, 'refs', 'heads'), { recursive: true });
  if (!existsSync(join(dir, 'HEAD'))) writeFileSync(join(dir, 'HEAD'), 'ref: refs/heads/main\n');
  if (!existsSync(join(dir, 'config'))) writeFileSync(join(dir, 'config'), '[core]\n\trepositoryformatversion = 0\n\tbare = true\n');
  return { dir };
}

const objectPath = (repo, sha) => join(repo.dir, 'objects', sha.slice(0, 2), sha.slice(2));

export function writeObject(repo, type, content) {
  const data = frame(type, toBuffer(content));
  const sha = sha1(data);
  const path = objectPath(repo, sha);
  if (!existsSync(path)) {
    mkdirSync(dirname(path), { recursive: true });
    const tmp = `${path}.${randomBytes(4).toString('hex')}.tmp`;
    writeFileSync(tmp, deflateSync(data), { mode: 0o444 });
    renameSync(tmp, path);
  }
  return sha;
}

export function readObject(repo, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`invalid object name ${sha}`);
  const path = objectPath(repo, sha);
  if (!existsSync(path)) throw new Error(`object ${sha} not found`);
  let data;
  try {
    data = inflateSync(readFileSync(path));
  } catch {
    throw new Error(`object ${sha} is corrupt (bad zlib data)`);
  }
  if (sha1(data) !== sha) throw new Error(`object ${sha} is corrupt (hash mismatch)`);
  const nul = data.indexOf(0);
  const [type, size] = data.toString('latin1', 0, nul).split(' ');
  const content = data.subarray(nul + 1);
  if (Number(size) !== content.length) throw new Error(`object ${sha} is corrupt (size mismatch)`);
  return { type, content };
}

function validatePath(path) {
  if (typeof path !== 'string' || path === '' || path.startsWith('/') || path.includes('\0')) throw new Error(`invalid path ${JSON.stringify(path)}`);
  for (const part of path.split('/')) {
    if (part === '' || part === '.' || part === '..' || part.toLowerCase() === '.git') throw new Error(`invalid path ${JSON.stringify(path)}`);
  }
}

function buildTree(repo, node) {
  const entries = [];
  for (const [name, child] of Object.entries(node)) {
    if (child.isDir) {
      entries.push({ name, mode: '40000', sha: buildTree(repo, child.children), dir: true });
    } else {
      entries.push({ name, mode: child.executable ? '100755' : '100644', sha: writeObject(repo, 'blob', child.content), dir: false });
    }
  }
  const sortKey = (e) => Buffer.from(e.dir ? `${e.name}/` : e.name);
  entries.sort((a, b) => Buffer.compare(sortKey(a), sortKey(b)));
  const body = Buffer.concat(entries.map((e) => Buffer.concat([Buffer.from(`${e.mode} ${e.name}\0`), Buffer.from(e.sha, 'hex')])));
  return writeObject(repo, 'tree', body);
}

export function writeTree(repo, files) {
  const root = Object.create(null);
  for (const [path, value] of Object.entries(files)) {
    validatePath(path);
    const parts = path.split('/');
    let node = root;
    parts.slice(0, -1).forEach((part, i) => {
      if (!node[part]) node[part] = { isDir: true, children: Object.create(null) };
      if (!node[part].isDir) throw new Error(`${parts.slice(0, i + 1).join('/')} is both a file and a directory`);
      node = node[part].children;
    });
    const leaf = parts.at(-1);
    if (node[leaf]) throw new Error(`${path} is both a file and a directory`);
    const spec = value !== null && typeof value === 'object' && !Buffer.isBuffer(value) ? value : { content: value };
    node[leaf] = { isDir: false, content: toBuffer(spec.content), executable: Boolean(spec.executable) };
  }
  return buildTree(repo, root);
}

export function readTree(repo, sha) {
  const { type, content } = readObject(repo, sha);
  if (type !== 'tree') throw new Error(`${sha} is a ${type}, not a tree`);
  const entries = [];
  let pos = 0;
  while (pos < content.length) {
    const space = content.indexOf(0x20, pos);
    const nul = content.indexOf(0, space);
    entries.push({
      mode: content.toString('latin1', pos, space),
      name: content.toString('utf8', space + 1, nul),
      sha: content.subarray(nul + 1, nul + 21).toString('hex'),
    });
    pos = nul + 21;
  }
  return entries;
}

const sanitize = (s, what) => {
  if (typeof s !== 'string' || /[<>\n\0]/.test(s) || s.trim() === '') throw new Error(`invalid ${what}`);
  return s;
};

function refPath(repo, branch) {
  if (!/^[A-Za-z0-9._/-]+$/.test(branch) || branch.includes('..')) throw new Error(`invalid branch name ${branch}`);
  return join(repo.dir, 'refs', 'heads', branch);
}

function branchTip(repo, branch) {
  const path = refPath(repo, branch);
  return existsSync(path) ? readFileSync(path, 'utf8').trim() : undefined;
}

export function commit(repo, { files, message, author, time = Math.floor(Date.now() / 1000), timezone = '+0000', branch = 'main' }) {
  const who = `${sanitize(author.name, 'author name')} <${sanitize(author.email, 'author email')}> ${time} ${timezone}`;
  const parent = branchTip(repo, branch);
  const tree = writeTree(repo, files);
  const lines = [`tree ${tree}`];
  if (parent) lines.push(`parent ${parent}`);
  lines.push(`author ${who}`, `committer ${who}`, '', message.endsWith('\n') ? message.slice(0, -1) : message);
  const sha = writeObject(repo, 'commit', `${lines.join('\n')}\n`);
  const path = refPath(repo, branch);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${sha}\n`);
  return sha;
}

function parsePerson(text) {
  const m = /^(.*) <(.*)> (\d+) ([+-]\d{4})$/.exec(text);
  if (!m) throw new Error(`malformed identity: ${text}`);
  return { name: m[1], email: m[2], time: Number(m[3]), timezone: m[4] };
}

export function readCommit(repo, sha) {
  const { type, content } = readObject(repo, sha);
  if (type !== 'commit') throw new Error(`${sha} is a ${type}, not a commit`);
  const text = content.toString('utf8');
  const split = text.indexOf('\n\n');
  const headers = text.slice(0, split).split('\n');
  const result = { tree: '', parents: [], author: null, committer: null, message: text.slice(split + 2) };
  for (const line of headers) {
    const space = line.indexOf(' ');
    const key = line.slice(0, space);
    const value = line.slice(space + 1);
    if (key === 'tree') result.tree = value;
    else if (key === 'parent') result.parents.push(value);
    else if (key === 'author') result.author = parsePerson(value);
    else if (key === 'committer') result.committer = parsePerson(value);
  }
  return result;
}

export function log(repo, branch = 'main') {
  const out = [];
  let sha = branchTip(repo, branch);
  while (sha) {
    const c = readCommit(repo, sha);
    out.push({ sha, ...c });
    sha = c.parents[0];
  }
  return out;
}

function walk(repo, treeSha, prefix, visit) {
  for (const e of readTree(repo, treeSha)) {
    const path = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.mode === '40000') walk(repo, e.sha, path, visit);
    else visit(path, e);
  }
}

export function readFileAt(repo, commitSha, path) {
  let found;
  walk(repo, readCommit(repo, commitSha).tree, '', (p, e) => { if (p === path) found = readObject(repo, e.sha).content; });
  return found;
}

export function checkout(repo, commitSha, targetDir) {
  const written = [];
  walk(repo, readCommit(repo, commitSha).tree, '', (path, e) => {
    const full = join(targetDir, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, readObject(repo, e.sha).content);
    chmodSync(full, e.mode === '100755' ? 0o755 : 0o644);
    written.push(path);
  });
  return written.sort();
}
