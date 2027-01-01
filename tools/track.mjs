#!/usr/bin/env node
// Runner for language tracks. A track is tracks/<name>/ with a track.json and lessons in
// tracks/<name>/<NN-module>/<NN-topic>/. Lesson ids are "<module>.<topic>", for example 04.03.
//
//   node tools/track.mjs <track> list | progress | check <id> | solution <id> | verify
//   node tools/track.mjs tracks        list installed tracks
//   node tools/track.mjs verify-all    verify every track (used by npm run verify)
//
// Adding a language needs no change here: see docs/adding-a-language.md.
import { existsSync, mkdtempSync, readdirSync, readFileSync, cpSync, rmSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tracksDir = join(root, 'tracks');
const NUMBERED = /^\d\d-/;

export function loadTracks() {
  return readdirSync(tracksDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(tracksDir, e.name, 'track.json')))
    .map((e) => ({ ...JSON.parse(readFileSync(join(tracksDir, e.name, 'track.json'), 'utf8')), dir: join(tracksDir, e.name) }))
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name));
}

const titleOf = (file, fallback) => (existsSync(file) ? (readFileSync(file, 'utf8').match(/^#\s+(.+)$/m) || [, fallback])[1] : fallback);

export function lessonsOf(track) {
  const out = [];
  for (const mod of readdirSync(track.dir).filter((n) => NUMBERED.test(n)).sort()) {
    const modDir = join(track.dir, mod);
    for (const topic of readdirSync(modDir).filter((n) => NUMBERED.test(n)).sort()) {
      const dir = join(modDir, topic);
      if (!existsSync(join(dir, 'README.md'))) continue;
      out.push({ id: `${mod.slice(0, 2)}.${topic.slice(0, 2)}`, module: mod, topic, dir, title: titleOf(join(dir, 'README.md'), topic) });
    }
  }
  return out;
}

function toolchain(track) {
  const r = spawnSync(track.tool, track.versionArgs, { encoding: 'utf8' });
  return r.error ? null : (r.stdout || r.stderr).trim().split('\n')[0];
}

// Runs a lesson's tests against the learner's file (default) or the reference solution.
function runLesson(track, lesson, { solutions = false, inherit = false } = {}) {
  let cwd = lesson.dir;
  let temp;
  if (solutions && track.mode === 'swap') {
    // Compiled languages: test a scratch copy whose exercise file is replaced by the solution.
    temp = mkdtempSync(join(track.dir, '.tmp-'));
    cpSync(lesson.dir, temp, { recursive: true });
    cpSync(join(lesson.dir, track.solution), join(temp, track.edit));
    cwd = temp;
  }
  const env = { ...process.env, ...track.env, SOLUTIONS: solutions ? '1' : '0' };
  const [cmd, ...args] = track.test;
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env, stdio: inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout?.on('data', (d) => (output += d));
    child.stderr?.on('data', (d) => (output += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), 120_000);
    const done = (code) => {
      clearTimeout(timer);
      if (temp) rmSync(temp, { recursive: true, force: true });
      resolve({ code, output });
    };
    child.on('error', () => done(127));
    child.on('close', done);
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

async function verifyTrack(track) {
  const version = toolchain(track);
  if (!version) return { skipped: `${track.tool} not installed`, problems: [] };
  const lessons = lessonsOf(track);
  const problems = [];
  await pool(lessons, track.parallel ?? 6, async (l) => {
    const missing = track.files.filter((f) => !existsSync(join(l.dir, f)));
    if (missing.length) return problems.push(`${track.name} ${l.id}: missing ${missing.join(', ')}`);
    const sol = await runLesson(track, l, { solutions: true });
    if (sol.code !== 0) problems.push(`${track.name} ${l.id}: solution fails\n${sol.output.split('\n').slice(-15).join('\n')}`);
    const start = await runLesson(track, l);
    if (start.code === 0) problems.push(`${track.name} ${l.id}: starter already passes`);
  });
  return { version, count: lessons.length, problems: problems.sort() };
}

const usage = (t) => `Usage: node tools/track.mjs ${t ?? '<track>'} <list | progress | check <id> | solution <id> | verify>`;
const runnerOf = (track) => track.runner ?? `npm run track -- ${track.name}`;

function find(lessons, raw) {
  const m = /^(\d{1,2})[.\-]?(\d{1,2})$/.exec(String(raw ?? '').trim());
  const key = m ? `${m[1].padStart(2, '0')}.${m[2].padStart(2, '0')}` : '';
  const hit = lessons.find((l) => l.id === key);
  if (!hit) {
    console.error(`No lesson "${raw ?? ''}". Ids look like 04.03.`);
    process.exit(2);
  }
  return hit;
}

async function main() {
  const [first, cmd, arg] = process.argv.slice(2);
  const tracks = loadTracks();

  if (first === 'tracks') {
    for (const t of tracks) console.log(`  ${t.name.padEnd(8)} ${t.title.padEnd(10)} ${String(lessonsOf(t).length).padStart(3)} lessons   ${runnerOf(t)} list`);
    return 0;
  }

  if (first === 'verify-all') {
    const problems = [];
    for (const t of tracks) {
      if (t.optional && process.env.VERIFY_OPTIONAL !== '1') { console.log(`SKIP ${t.name}: optional track (set VERIFY_OPTIONAL=1)`); continue; }
      const r = await verifyTrack(t);
      if (r.skipped) console.log(`SKIP ${t.name}: ${r.skipped}`);
      else console.log(`${r.problems.length ? 'FAIL' : 'OK'}: ${r.count} ${t.name} lessons (${r.version})`);
      problems.push(...r.problems);
    }
    if (problems.length) { console.error(problems.join('\n\n')); return 1; }
    return 0;
  }

  const track = tracks.find((t) => t.name === first);
  if (!track) { console.error(`${usage()}\nTracks: ${tracks.map((t) => t.name).join(', ')}`); return first ? 2 : 0; }
  const lessons = lessonsOf(track);
  const rel = (p) => relative(process.cwd(), p);

  if (cmd === 'list') {
    let mod = '';
    for (const l of lessons) {
      if (l.module !== mod) { mod = l.module; console.log(`\n${titleOf(join(track.dir, mod, 'README.md'), mod)}`); }
      console.log(`  ${l.id}  ${l.title}`);
    }
    console.log(`\nStart with: ${runnerOf(track)} check ${lessons[0]?.id ?? '04.01'}`);
    return 0;
  }
  if (cmd === 'check') {
    if (!toolchain(track)) { console.error(`${track.tool} is not installed.`); return 2; }
    const l = find(lessons, arg);
    console.log(`\n${l.id}  ${l.title}\nLesson:  ${rel(join(l.dir, 'README.md'))}\nEdit:    ${rel(join(l.dir, track.edit))}\n`);
    const r = await runLesson(track, l, { inherit: true });
    console.log(r.code === 0 ? `\nPASSED. Next: ${runnerOf(track)} list` : '\nNot yet. Read the failing assertion, fix the exercise, run again.');
    return r.code === 0 ? 0 : 1;
  }
  if (cmd === 'solution') {
    console.log(rel(join(find(lessons, arg).dir, track.solution)));
    return 0;
  }
  if (cmd === 'progress') {
    if (!toolchain(track)) { console.error(`${track.tool} is not installed.`); return 2; }
    const results = await pool(lessons, track.parallel ?? 6, (l) => runLesson(track, l));
    let done = 0;
    let mod = '';
    lessons.forEach((l, i) => {
      if (l.module !== mod) { mod = l.module; console.log(`\n${titleOf(join(track.dir, mod, 'README.md'), mod)}`); }
      const ok = results[i].code === 0;
      if (ok) done++;
      console.log(`  [${ok ? 'x' : ' '}] ${l.id}  ${l.title}`);
    });
    console.log(`\n${done}/${lessons.length} ${track.title} lessons complete`);
    return 0;
  }
  if (cmd === 'verify') {
    const r = await verifyTrack(track);
    if (r.skipped) { console.log(`SKIP ${track.name}: ${r.skipped}`); return 0; }
    if (r.problems.length) { console.error(r.problems.join('\n\n')); return 1; }
    console.log(`OK: ${r.count} ${track.name} lessons (${r.version})`);
    return 0;
  }
  console.error(usage(track.name));
  return cmd ? 2 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exit(await main());
