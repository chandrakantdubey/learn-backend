#!/usr/bin/env node
// Lesson runner: list, check, progress, solution, verify.
import { readdirSync, existsSync, readFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const lessonsDir = join(root, 'lessons');

function discover() {
  const out = [];
  for (const mod of readdirSync(lessonsDir).sort()) {
    const modDir = join(lessonsDir, mod);
    if (!/^\d\d-/.test(mod)) continue;
    for (const les of readdirSync(modDir).sort()) {
      if (!/^\d\d-/.test(les)) continue;
      const dir = join(modDir, les);
      const id = `${mod.slice(0, 2)}.${les.slice(0, 2)}`;
      const readme = readFileSync(join(dir, 'README.md'), 'utf8');
      const title = (readme.match(/^#\s+(.+)$/m) || [, les])[1];
      out.push({ id, mod, name: les, dir, title });
    }
  }
  return out;
}

function runTest(lesson, { solutions = false, inherit = false } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--no-warnings', '--test', join(lesson.dir, 'test.mjs')], {
      env: { ...process.env, SOLUTIONS: solutions ? '1' : '0' },
      stdio: inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout?.on('data', (d) => (output += d));
    child.stderr?.on('data', (d) => (output += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), 30_000);
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, output }); });
  });
}

async function pool(items, size, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; results[i] = await fn(items[i]); }
  }));
  return results;
}

function discoverProjects() {
  const dir = join(root, 'projects');
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(dir, e.name, 'test/acceptance.test.mjs')))
    .map((e) => {
      const readme = readFileSync(join(dir, e.name, 'README.md'), 'utf8');
      return { name: e.name, dir: join(dir, e.name), title: (readme.match(/^#\s+(.+)$/m) || [, e.name])[1] };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function runProject(project, target, { inherit = false } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--no-warnings', '--test', join(project.dir, 'test/acceptance.test.mjs')], {
      env: { ...process.env, PROJECT_TARGET: target },
      stdio: inherit ? 'inherit' : 'ignore',
    });
    const timer = setTimeout(() => child.kill('SIGKILL'), 120_000);
    child.on('close', (code) => { clearTimeout(timer); resolve(code); });
  });
}

function markdownFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...markdownFiles(full));
    else if (entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

function find(lessons, id) {
  const key = String(id ?? '').replace(/^(\d)\./, '0$1.').replace(/\.(\d)$/, '.0$1');
  const hit = lessons.find((l) => l.id === key);
  if (!hit) { console.error(`No lesson "${id}". Run: npm run list`); process.exit(2); }
  return hit;
}

const [cmd, arg] = process.argv.slice(2);
const lessons = discover();
const rel = (p) => relative(process.cwd(), p);

if (cmd === 'list') {
  let mod = '';
  for (const l of lessons) {
    if (l.mod !== mod) { mod = l.mod; console.log(`\n${mod}`); }
    console.log(`  ${l.id}  ${l.title}`);
  }
  console.log('\nStart one with: npm run check -- 01.01');
} else if (cmd === 'check') {
  const l = find(lessons, arg);
  console.log(`\n${l.id}  ${l.title}\nLesson:   ${rel(join(l.dir, 'README.md'))}\nEdit:     ${rel(join(l.dir, 'exercise.mjs'))}\n`);
  const { code } = await runTest(l, { inherit: true });
  console.log(code === 0 ? '\nPASSED. Next: npm run list' : '\nNot yet. Read the failing assertion, fix exercise.mjs, run again.');
  process.exit(code === 0 ? 0 : 1);
} else if (cmd === 'solution') {
  const l = find(lessons, arg);
  console.log(rel(join(l.dir, 'solution.mjs')));
} else if (cmd === 'progress') {
  const results = await pool(lessons, 8, (l) => runTest(l));
  let done = 0, mod = '';
  lessons.forEach((l, i) => {
    if (l.mod !== mod) { mod = l.mod; console.log(`\n${mod}`); }
    const ok = results[i].code === 0;
    if (ok) done++;
    console.log(`  [${ok ? 'x' : ' '}] ${l.id}  ${l.title}`);
  });
  console.log(`\n${done}/${lessons.length} lessons complete`);
} else if (cmd === 'verify') {
  // Maintainer check: every solution passes, every starter fails, every lesson is complete.
  const problems = [];
  const required = ['README.md', 'exercise.mjs', 'solution.mjs', 'test.mjs'];
  await pool(lessons, 8, async (l) => {
    const missing = required.filter((f) => !existsSync(join(l.dir, f)));
    if (missing.length) return problems.push(`${l.id}: missing ${missing.join(', ')}`);
    const sol = await runTest(l, { solutions: true });
    if (sol.code !== 0) problems.push(`${l.id}: solution fails\n${sol.output.split('\n').filter((x) => /not ok|Error|expected|actual/i.test(x)).slice(0, 12).join('\n')}`);
    const start = await runTest(l, { solutions: false });
    if (start.code === 0) problems.push(`${l.id}: starter already passes (tests are vacuous or starter is solved)`);
  });
  // Projects: reference passes, starter fails.
  const projects = discoverProjects();
  for (const project of projects) {
    if (!existsSync(join(project.dir, 'starter')) || !existsSync(join(project.dir, 'reference'))) {
      problems.push(`project ${project.name}: needs starter/ and reference/`);
      continue;
    }
    if ((await runProject(project, 'reference')) !== 0) problems.push(`project ${project.name}: reference solution fails its acceptance suite`);
    if ((await runProject(project, 'starter')) === 0) problems.push(`project ${project.name}: starter already passes its acceptance suite`);
  }

  // Markdown: every relative link must resolve.
  for (const file of markdownFiles(root)) {
    const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '');
    for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^(https?:|mailto:|#)/.test(target)) continue;
      const path = decodeURIComponent(target.split('#')[0]);
      if (path && !existsSync(join(dirname(file), path))) problems.push(`${relative(root, file)}: broken link ${target}`);
    }
  }

  // Language tracks: every solution passes and every starter fails (skipped when the toolchain is missing).
  for (const track of ['python', 'go']) {
    const r = spawnSync(process.execPath, [join(root, 'tools/track.mjs'), track, 'verify'], { encoding: 'utf8' });
    if (r.status !== 0) problems.push((r.stderr || r.stdout).trim());
  }

  // Site: the documentation site must build and every link must resolve.
  const site = spawnSync(process.execPath, [join(root, 'tools/build-site.mjs'), '--out', '_site'], { encoding: 'utf8' });
  if (site.status !== 0) problems.push(`site build failed:\n${(site.stderr || site.stdout).trim()}`);

  if (problems.length) { console.error(problems.sort().join('\n\n')); console.error(`\n${problems.length} problem(s)`); process.exit(1); }
  console.log(`OK: ${lessons.length} lessons, ${discoverProjects().length} projects and all Markdown links verified`);
} else if (cmd === 'projects') {
  for (const p of discoverProjects()) console.log(`  ${p.name.padEnd(24)} ${p.title}`);
  console.log('\nStart one with: npm run project -- <name>   (reference solution: npm run project -- <name> --reference)');
} else if (cmd === 'project') {
  const project = discoverProjects().find((p) => p.name === arg);
  if (!project) { console.error(`No project "${arg ?? ''}". Run: npm run projects`); process.exit(2); }
  const reference = process.argv.includes('--reference');
  console.log(`\n${project.title}\nSpec:  ${rel(join(project.dir, 'README.md'))}\nEdit:  ${rel(join(project.dir, 'starter'))}\n`);
  process.exit((await runProject(project, reference ? 'reference' : 'starter', { inherit: true })) === 0 ? 0 : 1);
} else {
  console.log('Usage: node tools/cli.mjs <list|check <id>|progress|solution <id>|projects|project <name> [--reference]|verify>');
  process.exit(cmd ? 2 : 0);
}
