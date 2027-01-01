#!/usr/bin/env node
// Repository commands: projects, project, verify.
// Lesson commands (list, check, progress, solution) live in tools/track.mjs; `npm run check` is the Node.js track.
import { readdirSync, existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTracks, lessonsOf } from './track.mjs';
import { LANGUAGES, discoverProjects, runProject, toolchain } from './projects.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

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

  // Projects: in every language with an installed toolchain, the reference passes and the starter fails.
  const projects = discoverProjects();
  const jobs = [];
  for (const lang of LANGUAGES) {
    if (!toolchain(lang)) { console.log(`SKIP ${lang.name} projects: ${lang.tool} not installed`); continue; }
    for (const project of projects.filter((p) => p.languages.includes(lang))) {
      for (const target of ['starter', 'reference']) {
        if (!existsSync(join(project.dir, lang.name, target))) problems.push(`project ${project.name} (${lang.name}): needs ${target}/`);
        else jobs.push({ project, lang, target });
      }
    }
  }
  const results = [];
  const queue = [...jobs];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job; (job = queue.shift());) results.push({ ...job, ...(await runProject(job.project, job.lang, job.target)) });
  }));
  for (const r of results) {
    if (r.target === 'reference' && r.code !== 0) problems.push(`project ${r.project.name} (${r.lang.name}): reference fails its acceptance suite\n${r.output.trim().split('\n').slice(-30).join('\n')}`);
    if (r.target === 'starter' && r.code === 0) problems.push(`project ${r.project.name} (${r.lang.name}): starter already passes its acceptance suite`);
  }
  for (const lang of LANGUAGES) {
    const n = projects.filter((p) => p.languages.includes(lang)).length;
    if (n && toolchain(lang)) console.log(`OK: ${n} ${lang.name} projects checked (${toolchain(lang)})`);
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

  // Handbook examples: copies in the chapters are current, and every example runs.
  const ex = spawnSync(process.execPath, [join(root, 'tools/examples.mjs'), '--check', '--run'], { encoding: 'utf8' });
  process.stdout.write(ex.stdout);
  if (ex.status !== 0) problems.push((ex.stderr || ex.stdout).trim());

  // Diagrams: shared sources must be in sync and every mermaid block must follow the style rules.
  const dia = spawnSync(process.execPath, [join(root, 'tools/diagrams.mjs'), '--check'], { encoding: 'utf8' });
  if (dia.status !== 0) problems.push((dia.stderr || dia.stdout).trim());

  // Site: the documentation site must build and every link must resolve.
  const site = spawnSync(process.execPath, [join(root, 'tools/build-site.mjs'), '--out', '_site'], { encoding: 'utf8' });
  if (site.status !== 0) problems.push(`site build failed:\n${(site.stderr || site.stdout).trim()}`);

  if (problems.length) { console.error(problems.sort().join('\n\n')); console.error(`\n${problems.length} problem(s)`); process.exit(1); }
  const counts = loadTracks().map((t) => `${lessonsOf(t).length} ${t.title}`).join(', ');
  console.log(`OK: lessons (${counts}), ${projects.length} projects, coverage table, diagrams, examples and all Markdown links verified`);
} else if (cmd === 'projects') {
  for (const p of discoverProjects()) console.log(`  ${p.name.padEnd(20)} ${p.languages.map((l) => l.name).join(', ').padEnd(20)} ${p.title}`);
  console.log('\nStart one with: npm run project -- <name> [--lang node|python|go]   (reference solution: add --reference)');
} else if (cmd === 'project') {
  const project = discoverProjects().find((p) => p.name === arg);
  if (!project) { console.error(`No project "${arg ?? ''}". Run: npm run projects`); process.exit(2); }
  const li = process.argv.indexOf('--lang');
  const langName = li > 0 ? process.argv[li + 1] : 'node';
  const lang = project.languages.find((l) => l.name === langName);
  if (!lang) { console.error(`${project.name} has no ${langName} version. Available: ${project.languages.map((l) => l.name).join(', ')}`); process.exit(2); }
  if (!toolchain(lang)) { console.error(`${lang.tool} is not installed`); process.exit(2); }
  const reference = process.argv.includes('--reference');
  console.log(`\n${project.title} (${lang.title})\nSpec:  ${rel(join(project.dir, 'README.md'))}\nAPI:   ${rel(join(project.dir, lang.name, 'README.md'))}\nEdit:  ${rel(join(project.dir, lang.name, 'starter'))}\n`);
  process.exit((await runProject(project, lang, reference ? 'reference' : 'starter', { inherit: true })).code === 0 ? 0 : 1);
} else {
  console.log('Usage: node tools/cli.mjs <projects | project <name> [--lang node|python|go] [--reference] | verify>\nLessons: npm run list | check <id> | progress (Node.js), npm run py -- ..., npm run go -- ..., npm run tracks');
  process.exit(cmd ? 2 : 0);
}
