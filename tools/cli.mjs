#!/usr/bin/env node
// Repository commands: projects, project, verify.
// Lesson commands (list, check, progress, solution) live in tools/track.mjs; `npm run check` is the Node.js track.
import { readdirSync, existsSync, readFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTracks, lessonsOf } from './track.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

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
    if (entry.name === 'node_modules' || entry.name.startsWith('.') || entry.name === '_site') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...markdownFiles(full));
    else if (entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

const [cmd, arg] = process.argv.slice(2);
const rel = (p) => relative(process.cwd(), p);

if (cmd === 'verify') {
  const problems = [];

  // Language tracks: every solution passes and every starter fails (skipped when a toolchain is missing).
  const tr = spawnSync(process.execPath, [join(root, 'tools/track.mjs'), 'verify-all'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  process.stdout.write(tr.stdout);
  if (tr.status !== 0) problems.push((tr.stderr || tr.stdout).trim());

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

  // Curriculum coverage table must match the lessons on disk.
  const cov = spawnSync(process.execPath, [join(root, 'tools/coverage.mjs'), '--check'], { encoding: 'utf8' });
  if (cov.status !== 0) problems.push((cov.stderr || cov.stdout).trim());

  // Diagrams: shared sources must be in sync and every mermaid block must follow the style rules.
  const dia = spawnSync(process.execPath, [join(root, 'tools/diagrams.mjs'), '--check'], { encoding: 'utf8' });
  if (dia.status !== 0) problems.push((dia.stderr || dia.stdout).trim());

  // Site: the documentation site must build and every link must resolve.
  const site = spawnSync(process.execPath, [join(root, 'tools/build-site.mjs'), '--out', '_site'], { encoding: 'utf8' });
  if (site.status !== 0) problems.push(`site build failed:\n${(site.stderr || site.stdout).trim()}`);

  if (problems.length) { console.error(problems.sort().join('\n\n')); console.error(`\n${problems.length} problem(s)`); process.exit(1); }
  const counts = loadTracks().map((t) => `${lessonsOf(t).length} ${t.title}`).join(', ');
  console.log(`OK: lessons (${counts}), ${projects.length} projects, coverage table, diagrams and all Markdown links verified`);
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
  console.log('Usage: node tools/cli.mjs <projects | project <name> [--reference] | verify>\nLessons: npm run list | check <id> | progress (Node.js), npm run py -- ..., npm run go -- ..., npm run tracks');
  process.exit(cmd ? 2 : 0);
}
