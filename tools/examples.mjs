#!/usr/bin/env node
// Runnable code examples for the handbook.
//
// An example is a file in curriculum/<part>/examples/<chapter>/<name>.{mjs,py,go}. A chapter shows it between markers:
//
//   <!-- example:<part>/<chapter>/<name>.mjs -->
//   ...a label line and a fenced copy of the file, written by this tool...
//   <!-- /example:<part>/<chapter>/<name>.mjs -->
//
//   node tools/examples.mjs            copy every example into the chapters that show it
//   node tools/examples.mjs --check    exit 1 if a copy is stale or a marker names a missing file
//   node tools/examples.mjs --run      run every example with an installed toolchain; exit 1 if one fails
//
// Examples use the standard library only, check their own results (assertions) and exit 0.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const curriculum = join(root, 'curriculum');
const check = process.argv.includes('--check');
const run = process.argv.includes('--run');

const KINDS = {
  '.mjs': { label: 'Node.js', lang: 'js', cmd: (f) => [process.execPath, ['--no-warnings', f]] },
  '.py': { label: 'Python', lang: 'python', cmd: (f) => ['python3', [f]], env: { PYTHONDONTWRITEBYTECODE: '1' } },
  '.go': { label: 'Go', lang: 'go', cmd: (f) => ['go', ['run', f]] },
  '.sh': { label: 'Shell', lang: 'bash' },
  '.txt': { label: 'Output', lang: 'text' },
};

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const exampleFile = (id) => {
  const [part, ...rest] = id.split('/');
  return join(curriculum, part, 'examples', ...rest);
};

function block(id, source) {
  const kind = KINDS[extname(id)] ?? { label: extname(id).slice(1), lang: '' };
  const code = source.replace(/\s+$/, '');
  const ticks = '`'.repeat(Math.max(3, ...[...code.matchAll(/`{3,}/g)].map((m) => m[0].length + 1)));
  return `**${kind.label}** (\`${id.split('/').pop()}\`)\n\n${ticks}${kind.lang}\n${code}\n${ticks}`;
}

const problems = [];
const used = new Set();
const pages = walk(curriculum).filter((f) => f.endsWith('.md') && !f.includes(`${join('curriculum', 'diagrams')}`));
const MARKER = /<!-- example:([\w./-]+) -->\n[\s\S]*?<!-- \/example:\1 -->/g;
for (const page of pages) {
  const text = readFileSync(page, 'utf8');
  const next = text.replace(MARKER, (whole, id) => {
    used.add(id);
    const file = exampleFile(id);
    if (!existsSync(file)) { problems.push(`${relative(root, page)}: example ${id} does not exist (${relative(root, file)})`); return whole; }
    return `<!-- example:${id} -->\n${block(id, readFileSync(file, 'utf8'))}\n<!-- /example:${id} -->`;
  });
  if (next !== text) {
    if (check) problems.push(`${relative(root, page)}: example copies are out of date (run npm run examples)`);
    else writeFileSync(page, next);
  }
}

const examples = walk(curriculum).filter((f) => f.includes(`${join('', 'examples', '')}`) && KINDS[extname(f)]);

if (run) {
  const runnable = examples.filter((f) => KINDS[extname(f)].cmd);
  const available = new Map();
  const has = (tool) => {
    if (!available.has(tool)) available.set(tool, !spawnSync(tool, ['--version'], { encoding: 'utf8' }).error || !spawnSync(tool, ['version'], { encoding: 'utf8' }).error);
    return available.get(tool);
  };
  const queue = [...runnable];
  let ran = 0;
  const skipped = new Set();
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let file; (file = queue.shift());) {
      const kind = KINDS[extname(file)];
      const [cmd, args] = kind.cmd(file);
      if (cmd !== process.execPath && !has(cmd)) { skipped.add(cmd); continue; }
      const cwd = mkdtempSync(join(tmpdir(), 'learn-backend-example-'));
      const result = await new Promise((resolve) => {
        const child = spawn(cmd, args, { cwd, env: { ...process.env, ...kind.env }, stdio: ['ignore', 'pipe', 'pipe'] });
        let output = '';
        child.stdout.on('data', (d) => (output += d));
        child.stderr.on('data', (d) => (output += d));
        const timer = setTimeout(() => child.kill('SIGKILL'), 30_000);
        child.on('error', () => { clearTimeout(timer); resolve({ code: 127, output }); });
        child.on('close', (code) => { clearTimeout(timer); resolve({ code, output }); });
      });
      rmSync(cwd, { recursive: true, force: true });
      ran++;
      if (result.code !== 0) problems.push(`${relative(root, file)}: exited with ${result.code}\n${result.output.trim().split('\n').slice(-15).join('\n')}`);
    }
  }));
  for (const tool of skipped) console.log(`SKIP examples for ${tool}: not installed`);
  if (!problems.length) console.log(`Examples OK: ${ran} examples ran.`);
}

if (problems.length) {
  console.error(problems.join('\n\n'));
  process.exit(1);
}
if (!run) console.log(`Examples ${check ? 'OK' : 'synced'}: ${examples.length} example files, ${used.size} shown in chapters.`);
