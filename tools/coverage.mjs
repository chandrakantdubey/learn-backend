#!/usr/bin/env node
// Generates the lesson tables that connect the shared curriculum to every language track.
//
//   node tools/coverage.mjs           rewrite the generated sections
//   node tools/coverage.mjs --check   exit 1 if any generated section is out of date (used by npm run verify)
//
// Generated sections sit between <!-- generated:NAME --> and <!-- /generated:NAME --> markers in:
//   curriculum/README.md                      coverage matrix (every topic x every language)
//   curriculum/<part>/README.md               lessons of the shared modules a handbook part practices
//   tracks/<lang>/README.md                   the track's modules and lessons
//   tracks/<lang>/<NN-module>/README.md       the module's lessons
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTracks, lessonsOf } from './track.mjs';
import { loadHandbook, partPageFor } from './handbook.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const tracks = loadTracks().map((t) => ({ ...t, lessons: lessonsOf(t) }));
const rel = (from, to) => posix.relative(posix.dirname(from), to);
const titleOf = (file, fallback) => (existsSync(join(root, file)) ? (readFileSync(join(root, file), 'utf8').match(/^#\s+(.+)$/m) || [, fallback])[1] : fallback);
const SHARED_FROM = 4; // modules 01-03 are language-specific, 04+ are shared topics
const lessonPath = (t, l) => `tracks/${t.name}/${l.module}/${l.topic}/README.md`;

const handbook = loadHandbook();
const conceptOf = (module) => partPageFor(module, handbook);
const stale = [];
function replaceSection(file, name, content) {
  const path = join(root, file);
  if (!existsSync(path)) { stale.push(`${file}: missing (needs a <!-- generated:${name} --> section)`); return; }
  const text = readFileSync(path, 'utf8');
  const open = `<!-- generated:${name} -->`;
  const close = `<!-- /generated:${name} -->`;
  const a = text.indexOf(open);
  const b = text.indexOf(close);
  if (a < 0 || b < a) { stale.push(`${file}: missing ${open} ... ${close} markers`); return; }
  const next = `${text.slice(0, a + open.length)}\n${content.trim()}\n${text.slice(b)}`;
  if (next === text) return;
  if (check) stale.push(`${file}: generated section "${name}" is out of date (run npm run coverage)`);
  else writeFileSync(path, next);
}

// ---- shared modules and their topics, keyed by "<module>/<topic>"
const sharedModules = [...new Set(tracks.flatMap((t) => t.lessons.map((l) => l.module)).filter((m) => Number(m.slice(0, 2)) >= SHARED_FROM))].sort();
const topicsOf = (module) => [...new Set(tracks.flatMap((t) => t.lessons.filter((l) => l.module === module).map((l) => l.topic)))].sort();
const find = (t, module, topic) => t.lessons.find((l) => l.module === module && l.topic === topic);
const topicNames = existsSync(join(root, 'curriculum/topics.json')) ? JSON.parse(readFileSync(join(root, 'curriculum/topics.json'), 'utf8')) : {};
const topicTitle = (module, topic) => {
  if (topicNames[`${module}/${topic}`]) return topicNames[`${module}/${topic}`];
  for (const t of tracks) { const l = find(t, module, topic); if (l) return l.title; }
  return topic;
};

// curriculum/README.md: the full matrix
{
  const file = 'curriculum/README.md';
  const header = `| Topic | ${tracks.map((t) => t.title).join(' | ')} |\n|---|${tracks.map(() => '---').join('|')}|`;
  const rows = [];
  for (const module of sharedModules) {
    const concept = conceptOf(module);
    const label = `${module.slice(0, 2)} ${concept ? titleOf(concept, module) : module}`;
    rows.push(`| **${concept ? `[${label}](${rel(file, concept)})` : label}** |${tracks.map(() => ' ').join('|')}|`);
    for (const topic of topicsOf(module)) {
      const cells = tracks.map((t) => { const l = find(t, module, topic); return l ? `[${l.id}](${rel(file, lessonPath(t, l))})` : 'not yet'; });
      rows.push(`| ${topicTitle(module, topic)} | ${cells.join(' | ')} |`);
    }
  }
  const counts = tracks.map((t) => `${t.title} ${t.lessons.length}`).join(', ');
  replaceSection(file, 'coverage', `Lessons per language: ${counts}. "not yet" marks a gap that a contributor can fill.\n\n${header}\n${rows.join('\n')}`);
}

// curriculum/README.md: the handbook's table of contents
{
  const file = 'curriculum/README.md';
  const blocks = handbook.map((part, n) => {
    const chapters = part.chapters.map((c) => `- **${c.number}.** [${c.title}](${rel(file, c.src)})`).join('\n');
    const exists = existsSync(join(root, part.index));
    const head = `**Part ${n + 1}. ${exists ? `[${part.title}](${rel(file, part.index)})` : part.title}**`;
    return chapters ? `${head}\n\n${chapters}` : `${head}\n\nChapters in progress.`;
  });
  const total = handbook.reduce((n, p) => n + p.chapters.length, 0);
  replaceSection(file, 'handbook', `${handbook.length} parts, ${total} chapters so far.\n\n${blocks.join('\n\n')}`);
}

// curriculum/<part>/README.md: the part's chapter list (only where the page has the markers)
for (const part of handbook) {
  const path = join(root, part.index);
  if (!existsSync(path) || !readFileSync(path, 'utf8').includes('<!-- generated:chapters -->')) continue;
  const list = part.chapters.map((c) => `- **${c.number}.** [${c.title}](${rel(part.index, c.src)})`).join('\n');
  replaceSection(part.index, 'chapters', list || 'Chapters in progress.');
}

// curriculum/<part>/README.md: lessons of the modules a handbook part practices, in every language
for (const part of handbook) {
  const modules = part.modules.filter((m) => sharedModules.includes(m));
  if (!modules.length) continue;
  const file = part.index;
  const header = `| Topic | ${tracks.map((t) => t.title).join(' | ')} |\n|---|${tracks.map(() => '---').join('|')}|`;
  const rows = modules.flatMap((module) => topicsOf(module).map((topic) => [module, topic])).map(([module, topic]) => `| ${topicTitle(module, topic)} | ${tracks.map((t) => { const l = find(t, module, topic); return l ? `[${l.id}](${rel(file, lessonPath(t, l))})` : 'not yet'; }).join(' | ')} |`);
  replaceSection(file, 'lessons', `${header}\n${rows.join('\n')}`);
}

// tracks/<lang>/README.md and tracks/<lang>/<module>/README.md
for (const t of tracks) {
  const trackFile = `tracks/${t.name}/README.md`;
  const modules = [...new Set(t.lessons.map((l) => l.module))];
  const blocks = modules.map((m) => {
    const moduleFile = `tracks/${t.name}/${m}/README.md`;
    const lessons = t.lessons.filter((l) => l.module === m);
    return `**[${titleOf(moduleFile, m)}](${rel(trackFile, moduleFile)})**\n\n${lessons.map((l) => `- [${l.id} ${l.title}](${rel(trackFile, lessonPath(t, l))})`).join('\n')}`;
  });
  replaceSection(trackFile, 'lessons', `${t.lessons.length} lessons in ${modules.length} modules.\n\n${blocks.join('\n\n')}`);
  for (const m of modules) {
    const moduleFile = `tracks/${t.name}/${m}/README.md`;
    const lessons = t.lessons.filter((l) => l.module === m);
    const table = `| Lesson | Run |\n|---|---|\n${lessons.map((l) => `| [${l.id} ${l.title}](${rel(moduleFile, lessonPath(t, l))}) | \`${t.runner} check ${l.id}\` |`).join('\n')}`;
    replaceSection(moduleFile, 'lessons', table);
  }
}

if (stale.length) {
  console.error(stale.join('\n'));
  process.exit(1);
}
if (!check) console.log(`Coverage tables updated (${sharedModules.length} shared modules, ${tracks.length} tracks).`);
