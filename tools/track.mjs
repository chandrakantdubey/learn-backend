#!/usr/bin/env node
// Runner for language tracks (tracks/<name>/track.json): list, check, solution, verify.
// Usage: node tools/track.mjs <track> <list | check <id> | solution <id> | verify>
//        node tools/track.mjs tracks            list the installed tracks
//        node tools/track.mjs verify-all        verify every track (used by `npm run verify`)
// Adding a language: see docs/adding-a-language.md. No code changes are needed here.
import { existsSync, mkdtempSync, readdirSync, readFileSync, cpSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tracksDir = join(root, 'tracks');

function loadTracks() {
  return readdirSync(tracksDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(tracksDir, e.name, 'track.json')))
    .map((e) => ({ ...JSON.parse(readFileSync(join(tracksDir, e.name, 'track.json'), 'utf8')), dir: join(tracksDir, e.name) }));
}

function lessonsOf(track) {
  return readdirSync(track.dir)
    .filter((n) => /^\d\d-/.test(n) && existsSync(join(track.dir, n, 'README.md')))
    .sort()
    .map((name) => {
      const dir = join(track.dir, name);
      const title = (readFileSync(join(dir, 'README.md'), 'utf8').match(/^#\s+(.+)$/m) || [, name])[1];
      return { id: name.slice(0, 2), name, dir, title };
    });
}

function toolchain(track) {
  const r = spawnSync(track.tool, track.versionArgs, { encoding: 'utf8' });
  return r.error ? null : (r.stdout || r.stderr).trim();
}

// Runs a lesson's tests against the learner's file or the reference solution.
function runLesson(track, lesson, { solutions, inherit }) {
  let cwd = lesson.dir;
  let temp;
  const env = { ...process.env, ...track.env, SOLUTIONS: solutions ? '1' : '0' };
  if (solutions && track.mode === 'swap') {
    // Compile/run a scratch copy whose exercise file is replaced by the solution.
    temp = mkdtempSync(join(track.dir, '.tmp-'));
    cpSync(lesson.dir, temp, { recursive: true });
    cpSync(join(lesson.dir, track.solution), join(temp, track.edit));
    cwd = temp;
  }
  try {
    const [cmd, ...args] = track.test;
    return spawnSync(cmd, args, { cwd, env, encoding: 'utf8', stdio: inherit ? 'inherit' : 'pipe', timeout: 120_000 });
  } finally {
    if (temp) rmSync(temp, { recursive: true, force: true });
  }
}

function verifyTrack(track) {
  const version = toolchain(track);
  if (!version) return { skipped: `${track.tool} not installed`, problems: [] };
  const problems = [];
  const lessons = lessonsOf(track);
  for (const l of lessons) {
    const missing = track.files.filter((f) => !existsSync(join(l.dir, f)));
    if (missing.length) { problems.push(`${track.name} ${l.id}: missing ${missing.join(', ')}`); continue; }
    const sol = runLesson(track, l, { solutions: true, inherit: false });
    if (sol.status !== 0) problems.push(`${track.name} ${l.id}: solution fails\n${(sol.stdout + sol.stderr).split('\n').slice(-15).join('\n')}`);
    const start = runLesson(track, l, { solutions: false, inherit: false });
    if (start.status === 0) problems.push(`${track.name} ${l.id}: starter already passes`);
  }
  return { version, count: lessons.length, problems };
}

const [first, cmd, arg] = process.argv.slice(2);
const tracks = loadTracks();

if (first === 'tracks') {
  for (const t of tracks) console.log(`  ${t.name.padEnd(12)} ${String(lessonsOf(t).length).padStart(3)} lessons   npm run ${t.shortcut ?? 'track'} -- list`);
  process.exit(0);
}

if (first === 'verify-all') {
  const problems = [];
  for (const t of tracks) {
    if (t.optional && process.env.VERIFY_OPTIONAL !== '1') { console.log(`SKIP ${t.name}: optional track (set VERIFY_OPTIONAL=1)`); continue; }
    const r = verifyTrack(t);
    if (r.skipped) console.log(`SKIP ${t.name}: ${r.skipped}`);
    else console.log(`${r.problems.length ? 'FAIL' : 'OK'}: ${r.count} ${t.name} lessons (${r.version})`);
    problems.push(...r.problems);
  }
  if (problems.length) { console.error(problems.join('\n\n')); process.exit(1); }
  process.exit(0);
}

const track = tracks.find((t) => t.name === first);
if (!track) {
  console.error(`Usage: node tools/track.mjs <${tracks.map((t) => t.name).join('|')}> <list | check <id> | solution <id> | verify>\n       node tools/track.mjs tracks | verify-all`);
  process.exit(first ? 2 : 0);
}
const lessons = lessonsOf(track);
const find = (id) => {
  const hit = lessons.find((l) => l.id === String(id ?? '').padStart(2, '0'));
  if (!hit) { console.error(`No ${track.name} lesson "${id ?? ''}". Run: node tools/track.mjs ${track.name} list`); process.exit(2); }
  return hit;
};
const runner = `npm run ${track.shortcut ?? `track -- ${track.name}`} --`;

if (cmd === 'list') {
  for (const l of lessons) console.log(`  ${l.id}  ${l.title}`);
  console.log(`\nStart one with: ${runner} check 01`);
} else if (cmd === 'check') {
  if (!toolchain(track)) { console.error(`${track.tool} is not installed.`); process.exit(2); }
  const l = find(arg);
  console.log(`\n${l.id}  ${l.title}\nLesson:  ${relative(root, join(l.dir, 'README.md'))}\nEdit:    ${relative(root, join(l.dir, track.edit))}\n`);
  const r = runLesson(track, l, { solutions: false, inherit: true });
  console.log(r.status === 0 ? '\nPASSED. Next lesson.' : '\nNot yet. Read the failing assertion, fix the exercise, run again.');
  process.exit(r.status === 0 ? 0 : 1);
} else if (cmd === 'solution') {
  console.log(relative(root, join(find(arg).dir, track.solution)));
} else if (cmd === 'verify') {
  const r = verifyTrack(track);
  if (r.skipped) { console.log(`SKIP ${track.name}: ${r.skipped}`); process.exit(0); }
  if (r.problems.length) { console.error(r.problems.join('\n\n')); process.exit(1); }
  console.log(`OK: ${r.count} ${track.name} lessons (${r.version})`);
} else {
  console.error(`Usage: node tools/track.mjs ${track.name} <list | check <id> | solution <id> | verify>`);
  process.exit(cmd ? 2 : 0);
}
