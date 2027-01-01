import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, readdir, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import zlib from 'node:zlib';
import { load } from '../../../../tools/load.mjs';
const { storageName, sanitizeDisplayName, detectType, validateUpload, readLimited, safeEntryName, extractZip } =
  await load(import.meta.url);

const temps = [];
async function tempDir() {
  const dir = await mkdtemp(join(tmpdir(), 'uploads-'));
  temps.push(dir);
  return dir;
}
after(async () => {
  for (const dir of temps) await rm(dir, { recursive: true, force: true });
});

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const PDF = Buffer.from('%PDF-1.7\n%...');
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 20, 0]);

// ---- ZIP builder used by the tests (writes local headers, central directory, EOCD) ----
function buildZip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name);
    const data = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data ?? '');
    const deflate = e.method === 'deflate';
    const body = deflate ? zlib.deflateRawSync(data) : data;
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE((3 << 8) | 20, 4); // made on Unix
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(deflate ? 8 : 0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(((e.mode ?? 0o100644) << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, body);
    centrals.push(central, name);
    offset += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

async function tree(dir, prefix = '') {
  const out = [];
  for (const d of await readdir(dir, { withFileTypes: true })) {
    if (d.isDirectory()) out.push(prefix + d.name + '/', ...(await tree(join(dir, d.name), prefix + d.name + '/')));
    else out.push(prefix + d.name);
  }
  return out.sort();
}

async function rejected(zip, code, limits) {
  const parent = await tempDir();
  const dest = join(parent, 'dest');
  await assert.rejects(extractZip(zip, dest, limits), (e) => e.code === code, code);
  let files = [];
  try {
    files = await tree(dest);
  } catch {}
  assert.deepEqual(files, [], 'nothing may be written for a rejected archive');
}

// ---- storage names ----
test('storageName is 32 hex characters plus an extension from the detected type', () => {
  const r = Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex');
  assert.equal(storageName('png', r), '000102030405060708090a0b0c0d0e0f.png');
  assert.equal(storageName('jpeg', r), '000102030405060708090a0b0c0d0e0f.jpg');
  assert.equal(storageName('pdf', r), '000102030405060708090a0b0c0d0e0f.pdf');
  assert.equal(storageName('zip', new Uint8Array(16).fill(255)), 'ffffffffffffffffffffffffffffffff.zip');
});

test('storageName rejects unknown kinds and wrong random length', () => {
  assert.equal(storageName('png', new Uint8Array(16)), '00000000000000000000000000000000.png');
  assert.throws(() => storageName('exe', new Uint8Array(16)));
  assert.throws(() => storageName('php', new Uint8Array(16)));
  assert.throws(() => storageName('__proto__', new Uint8Array(16)));
  assert.throws(() => storageName('png', new Uint8Array(15)));
  assert.throws(() => storageName('png', new Uint8Array(17)));
  assert.throws(() => storageName('png', undefined));
});

// ---- display names ----
test('sanitizeDisplayName keeps only the last path component', () => {
  assert.equal(sanitizeDisplayName('report.pdf'), 'report.pdf');
  assert.equal(sanitizeDisplayName('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeDisplayName('C:\\Users\\ann\\holiday photo.png'), 'holiday photo.png');
  assert.equal(sanitizeDisplayName('/var/www/x.php'), 'x.php');
  assert.equal(sanitizeDisplayName('a/b\\c/d.txt'), 'd.txt');
});

test('sanitizeDisplayName removes controls, bidi overrides and reserved characters', () => {
  assert.equal(sanitizeDisplayName('a\0b.txt'), 'ab.txt');
  assert.equal(sanitizeDisplayName('evil\u202Egpj.exe'), 'evilgpj.exe');
  assert.equal(sanitizeDisplayName('a\u200Bb\uFEFF.txt'), 'ab.txt');
  assert.equal(sanitizeDisplayName('bell\x07.txt'), 'bell.txt');
  assert.equal(sanitizeDisplayName('<img src=x>.png'), '_img src=x_.png');
  assert.equal(sanitizeDisplayName('a:b"c|d?e*f.txt'), 'a_b_c_d_e_f.txt');
});

test('sanitizeDisplayName collapses whitespace and trims spaces and dots', () => {
  assert.equal(sanitizeDisplayName('  my   file \t name .txt  '), 'my file name .txt');
  assert.equal(sanitizeDisplayName('line1\nline2.txt'), 'line1 line2.txt');
  assert.equal(sanitizeDisplayName('a \0 b'), 'a  b');
  assert.equal(sanitizeDisplayName('.htaccess'), 'htaccess');
  assert.equal(sanitizeDisplayName('...hidden.'), 'hidden');
  assert.equal(sanitizeDisplayName('name.txt. .'), 'name.txt');
});

test('sanitizeDisplayName falls back to "upload" and limits the length', () => {
  for (const empty of ['', '   ', '..', '.', '/', 'a/', '\u202E', '\0\0']) {
    assert.equal(sanitizeDisplayName(empty), 'upload', JSON.stringify(empty));
  }
  assert.equal(sanitizeDisplayName('a'.repeat(300)), 'a'.repeat(100));
  assert.equal(sanitizeDisplayName('é'.repeat(150)), 'é'.repeat(100));
  assert.equal(sanitizeDisplayName('😀'.repeat(150)), '😀'.repeat(100));
  assert.equal(sanitizeDisplayName('a'.repeat(99) + ' .txt'), 'a'.repeat(99));
  assert.equal(sanitizeDisplayName('ünïcode-名前.txt'), 'ünïcode-名前.txt');
});

// ---- magic bytes ----
test('detectType recognises PNG, JPEG, PDF and ZIP by their first bytes', () => {
  assert.equal(detectType(PNG), 'png');
  assert.equal(detectType(JPEG), 'jpeg');
  assert.equal(detectType(PDF), 'pdf');
  assert.equal(detectType(ZIP), 'zip');
  assert.equal(detectType(Buffer.from([0x50, 0x4b, 0x05, 0x06, 0, 0])), 'zip');
  assert.equal(detectType(new Uint8Array(PNG)), 'png');
});

test('detectType returns null for everything else, including truncated signatures', () => {
  assert.equal(detectType(Buffer.alloc(0)), null);
  assert.equal(detectType(Buffer.from('<html><script>alert(1)</script>')), null);
  assert.equal(detectType(Buffer.from('GIF89a')), null);
  assert.equal(detectType(PNG.subarray(0, 7)), null);
  assert.equal(detectType(JPEG.subarray(0, 2)), null);
  assert.equal(detectType(Buffer.from('%PDF')), null);
  assert.equal(detectType(Buffer.from(' %PDF-1.4')), null);
  assert.equal(detectType(Buffer.from('PK\x01\x02')), null);
  assert.equal(detectType(undefined), null);
});

test('validateUpload returns the kind when declared type and content agree', () => {
  assert.equal(validateUpload('image/png', PNG), 'png');
  assert.equal(validateUpload('IMAGE/JPEG', JPEG), 'jpeg');
  assert.equal(validateUpload('application/pdf; charset=binary', PDF), 'pdf');
  assert.equal(validateUpload(' application/zip ', ZIP), 'zip');
  assert.equal(validateUpload('application/x-zip-compressed', ZIP), 'zip');
});

test('validateUpload rejects content that is not a supported type', () => {
  const html = Buffer.from('<html><script>alert(1)</script></html>');
  for (const declared of ['image/png', 'text/html', undefined]) {
    assert.throws(() => validateUpload(declared, html), (e) => e.code === 'EUPLOAD_UNSUPPORTED');
  }
  assert.throws(() => validateUpload('image/png', Buffer.alloc(0)), (e) => e.code === 'EUPLOAD_UNSUPPORTED');
});

test('validateUpload rejects a declared type that disagrees with the content', () => {
  assert.throws(() => validateUpload('image/png', PDF), (e) => e.code === 'EUPLOAD_MISMATCH');
  assert.throws(() => validateUpload('image/jpeg', PNG), (e) => e.code === 'EUPLOAD_MISMATCH');
  assert.throws(() => validateUpload('application/octet-stream', PNG), (e) => e.code === 'EUPLOAD_MISMATCH');
  assert.throws(() => validateUpload(undefined, PNG), (e) => e.code === 'EUPLOAD_MISMATCH');
  assert.throws(() => validateUpload('', ZIP), (e) => e.code === 'EUPLOAD_MISMATCH');
});

// ---- size limits while streaming ----
async function* chunks(list) {
  for (const c of list) yield c;
}

test('readLimited concatenates chunks up to and including the limit', async () => {
  assert.equal((await readLimited(chunks([Buffer.from('abc'), Buffer.from('def')]), 6)).toString(), 'abcdef');
  assert.equal((await readLimited(chunks([]), 0)).length, 0);
  assert.equal((await readLimited(chunks([new Uint8Array([1, 2, 3])]), 10)).length, 3);
  assert.ok(Buffer.isBuffer(await readLimited(chunks([Buffer.from('x')]), 1)));
});

test('readLimited rejects as soon as the limit is crossed and stops reading', async () => {
  let pulled = 0;
  let closed = false;
  async function* endless() {
    try {
      for (;;) {
        pulled++;
        yield Buffer.alloc(4);
      }
    } finally {
      closed = true;
    }
  }
  await assert.rejects(readLimited(endless(), 10), (e) => e.code === 'EUPLOAD_TOO_LARGE');
  assert.ok(pulled <= 3, `pulled ${pulled} chunks`);
  assert.equal(closed, true, 'the source must be released');
  await assert.rejects(readLimited(chunks([Buffer.from('abcdefg')]), 6), (e) => e.code === 'EUPLOAD_TOO_LARGE');
  await assert.rejects(readLimited(chunks([Buffer.from('a')]), 0), (e) => e.code === 'EUPLOAD_TOO_LARGE');
});

// ---- entry names ----
test('safeEntryName normalizes safe names', () => {
  assert.equal(safeEntryName('a.txt'), 'a.txt');
  assert.equal(safeEntryName('dir/a.txt'), 'dir/a.txt');
  assert.equal(safeEntryName('./dir//a.txt'), 'dir/a.txt');
  assert.equal(safeEntryName('a/../b.txt'), 'b.txt');
  assert.equal(safeEntryName('dir/'), 'dir/');
  assert.equal(safeEntryName('dir/sub/../'), 'dir/');
  assert.equal(safeEntryName('dir\\a.txt'), 'dir/a.txt');
  assert.equal(safeEntryName('..hidden'), '..hidden');
  assert.equal(safeEntryName('a..b/c'), 'a..b/c');
});

test('safeEntryName rejects traversal, absolute paths, drive letters, NUL and empty names', () => {
  const bad = [
    '../evil.txt', 'a/../../evil.txt', '..', '../', 'a/b/../../../x', '/etc/passwd', '//server/share', '\\windows\\x',
    '..\\evil.txt', 'a\\..\\..\\evil.txt', 'C:\\x.txt', 'c:/x.txt', 'C:x.txt', 'a\0b', '', '.', './', '/', 'a/..',
  ];
  for (const name of bad) {
    assert.throws(() => safeEntryName(name), (e) => e.code === 'EZIP_PATH', JSON.stringify(name));
  }
});

// ---- extraction ----
test('extractZip writes files and directories from stored and deflated entries', async () => {
  const dest = join(await tempDir(), 'out');
  const zip = buildZip([
    { name: 'docs/', data: '', mode: 0o040755 },
    { name: 'docs/readme.txt', data: 'hello', method: 'deflate' },
    { name: 'data.bin', data: Buffer.from([0, 1, 2, 3]) },
    { name: 'deep/er/file.txt', data: 'nested', method: 'deflate' },
    { name: './rel/../norm.txt', data: 'normalized' },
    { name: 'empty.txt', data: '' },
  ]);
  const written = await extractZip(zip, dest);
  assert.deepEqual(written, ['docs/readme.txt', 'data.bin', 'deep/er/file.txt', 'norm.txt', 'empty.txt']);
  assert.equal(await readFile(join(dest, 'docs/readme.txt'), 'utf8'), 'hello');
  assert.deepEqual([...(await readFile(join(dest, 'data.bin')))], [0, 1, 2, 3]);
  assert.equal(await readFile(join(dest, 'deep/er/file.txt'), 'utf8'), 'nested');
  assert.equal(await readFile(join(dest, 'norm.txt'), 'utf8'), 'normalized');
  assert.equal((await stat(join(dest, 'docs'))).isDirectory(), true);
  assert.equal((await stat(join(dest, 'empty.txt'))).size, 0);
});

test('extractZip rejects zip slip names and writes nothing', async () => {
  for (const name of ['../evil.txt', 'a/../../evil.txt', '/tmp/evil.txt', '..\\evil.txt', 'C:\\evil.txt']) {
    await rejected(buildZip([{ name, data: 'x' }]), 'EZIP_PATH');
  }
});

test('extractZip does not create a file outside the destination', async () => {
  const parent = await tempDir();
  const dest = join(parent, 'dest');
  await assert.rejects(extractZip(buildZip([{ name: '../evil.txt', data: 'x' }]), dest), (e) => e.code === 'EZIP_PATH');
  assert.equal((await readdir(parent)).includes('evil.txt'), false);
});

test('extractZip is all or nothing: a bad entry after good ones leaves the destination empty', async () => {
  const zip = buildZip([
    { name: 'good1.txt', data: 'a' },
    { name: 'good2.txt', data: 'b', method: 'deflate' },
    { name: '../bad.txt', data: 'c' },
  ]);
  await rejected(zip, 'EZIP_PATH');
});

test('extractZip rejects symlink entries', async () => {
  await rejected(buildZip([{ name: 'link', data: '/etc/passwd', mode: 0o120777 }]), 'EZIP_SYMLINK');
  await rejected(buildZip([{ name: 'ok.txt', data: 'a' }, { name: 'dir/link', data: '../..', mode: 0o120755 }]), 'EZIP_SYMLINK');
});

test('extractZip rejects duplicate entries, including a file and a directory with one name', async () => {
  await rejected(buildZip([{ name: 'a.txt', data: '1' }, { name: 'a.txt', data: '2' }]), 'EZIP_DUPLICATE');
  await rejected(buildZip([{ name: 'a.txt', data: '1' }, { name: './a.txt', data: '2' }]), 'EZIP_DUPLICATE');
  await rejected(buildZip([{ name: 'a', data: '1' }, { name: 'a/', data: '', mode: 0o040755 }]), 'EZIP_DUPLICATE');
});

test('extractZip limits the number of entries (directories count)', async () => {
  const many = Array.from({ length: 5 }, (_, i) => ({ name: `f${i}.txt`, data: String(i) }));
  await rejected(buildZip(many), 'EZIP_ENTRIES', { maxEntries: 4 });
  const dest = join(await tempDir(), 'out');
  assert.equal((await extractZip(buildZip(many), dest, { maxEntries: 5 })).length, 5);
  await rejected(buildZip([{ name: 'd/', data: '', mode: 0o040755 }, { name: 'd/a', data: 'x' }]), 'EZIP_ENTRIES', { maxEntries: 1 });
  const defaults = Array.from({ length: 101 }, (_, i) => ({ name: `f${i}`, data: '' }));
  await rejected(buildZip(defaults), 'EZIP_ENTRIES');
});

test('extractZip limits the total uncompressed size', async () => {
  const two = buildZip([{ name: 'a', data: 'x'.repeat(600) }, { name: 'b', data: 'y'.repeat(600) }]);
  await rejected(two, 'EZIP_SIZE', { maxTotalBytes: 1000 });
  await rejected(buildZip([{ name: 'a', data: 'x'.repeat(1001) }]), 'EZIP_SIZE', { maxTotalBytes: 1000 });
  const dest = join(await tempDir(), 'out');
  assert.equal((await extractZip(two, dest, { maxTotalBytes: 1200 })).length, 2);
});

test('extractZip rejects a zip bomb by compression ratio', async () => {
  const bomb = buildZip([{ name: 'zeros.bin', data: Buffer.alloc(1024 * 1024), method: 'deflate' }]);
  assert.ok(bomb.length < 5000, 'the bomb is small on the wire');
  await rejected(bomb, 'EZIP_RATIO');
  await rejected(bomb, 'EZIP_RATIO', { maxTotalBytes: 100 * 1024 * 1024 });
  const dest = join(await tempDir(), 'out');
  assert.deepEqual(await extractZip(bomb, dest, { maxRatio: 100000 }), ['zeros.bin']);
});

test('extractZip checks the ratio per entry and accepts ordinary compressible text', async () => {
  const text = 'the quick brown fox jumps over the lazy dog. '.repeat(20);
  const dest = join(await tempDir(), 'out');
  const zip = buildZip([{ name: 'fox.txt', data: text, method: 'deflate' }]);
  assert.deepEqual(await extractZip(zip, dest, { maxRatio: 100 }), ['fox.txt']);
  await rejected(zip, 'EZIP_RATIO', { maxRatio: 2 });
});

test('extractZip rejects a non-empty entry that claims zero compressed bytes', async () => {
  const zip = buildZip([{ name: 'a', data: 'hello' }]);
  // Central directory layout: compressed size at +20. Rewrite it to 0.
  const cd = zip.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  zip.writeUInt32LE(0, cd + 20);
  await assert.rejects(extractZip(zip, join(await tempDir(), 'out')), (e) => e.code === 'EZIP_RATIO');
});
