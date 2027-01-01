#!/usr/bin/env node
// Keeps shared diagrams in sync and enforces the diagram rules.
//
//   node tools/diagrams.mjs           copy every shared diagram into the pages that show it
//   node tools/diagrams.mjs --check   fail if a copy is stale or a rule is broken (used by npm run verify)
//
// A shared diagram is curriculum/diagrams/<NN-module>/<NN-topic>.md. It is copied into the README of that
// topic in every language track, between <!-- diagram:<module>/<topic> --> and <!-- /diagram:<module>/<topic> -->.
// When a lesson README has no marker yet, the section is inserted before its first "## " heading.
// Any other page can show a shared diagram by adding the two markers by hand.
//
// Rules checked for every mermaid block in the repository:
//   - a caption line "*Figure: ...*" directly above it (blank lines allowed)
//   - the first line is a supported diagram type
//   - shared sources contain no relative links (they are copied to pages at different depths)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const SOURCES = join(root, 'curriculum/diagrams');
const TYPES = /^(flowchart (TD|TB|LR|RL|BT)|sequenceDiagram|stateDiagram-v2|erDiagram|classDiagram|gantt|timeline|mindmap|pie( title .*)?)\s*$/;
const problems = [];
let written = 0;

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '_site', '.git', '.kiro', 'vendor'].includes(e.name)) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) walk(full, out);
    else if (e.name.endsWith('.md')) out.push(full);
  }
  return out;
}

// ---- load shared sources
const sources = new Map();
if (existsSync(SOURCES)) {
  for (const file of walk(SOURCES)) {
    const id = relative(SOURCES, file).replace(/\\/g, '/').replace(/\.md$/, '');
    if (id === 'README') continue;
    const body = readFileSync(file, 'utf8').trim();
    if (/\]\((?!https?:|#)/.test(body)) problems.push(`curriculum/diagrams/${id}.md: shared diagrams must not contain relative links`);
    if (!/```mermaid/.test(body)) problems.push(`curriculum/diagrams/${id}.md: no mermaid block`);
    sources.set(id, body);
  }
}

// ---- sync into lesson READMEs of every track (and any page with a marker)
const tracks = readdirSync(join(root, 'tracks'), { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(join(root, 'tracks', e.name, 'track.json'))).map((e) => e.name);

const section = (id, body) => `<!-- diagram:${id} -->\n${body}\n<!-- /diagram:${id} -->`;

function syncFile(file, ids, insertMissing) {
  const text = readFileSync(file, 'utf8');
  let next = text;
  for (const id of ids) {
    const open = `<!-- diagram:${id} -->`;
    const close = `<!-- /diagram:${id} -->`;
    const a = next.indexOf(open);
    const b = next.indexOf(close);
    if (a >= 0 && b > a) {
      next = next.slice(0, a) + section(id, sources.get(id)) + next.slice(b + close.length);
    } else if (insertMissing) {
      const h = next.search(/^## /m);
      const at = h >= 0 ? h : next.length;
      next = `${next.slice(0, at)}${section(id, sources.get(id))}\n\n${next.slice(at)}`;
    }
  }
  if (next !== text) {
    if (check) problems.push(`${relative(root, file)}: shared diagram copy is missing or out of date (run npm run diagrams)`);
    else { writeFileSync(file, next); written++; }
  }
}

for (const id of sources.keys()) {
  const [module, topic] = id.split('/');
  for (const t of tracks) {
    const readme = join(root, 'tracks', t, module, topic ?? '', 'README.md');
    if (topic && existsSync(readme)) syncFile(readme, [id], true);
  }
}

// Pages that reference shared diagrams by marker.
for (const file of walk(root)) {
  if (file.startsWith(SOURCES)) continue;
  const text = readFileSync(file, 'utf8');
  const ids = [...text.matchAll(/<!-- diagram:([\w./-]+) -->/g)].map((m) => m[1]);
  const inCode = (id) => {
    // ignore markers that appear inside fenced code (documentation examples)
    const fences = text.split(/^```/m);
    return fences.some((part, i) => i % 2 === 1 && part.includes(`<!-- diagram:${id} -->`));
  };
  const real = ids.filter((id) => !inCode(id));
  for (const id of real) if (!sources.has(id)) problems.push(`${relative(root, file)}: marker names a missing diagram curriculum/diagrams/${id}.md`);
  syncFile(file, real.filter((id) => sources.has(id)), false);
}

// ---- rules for every mermaid block
let blocks = 0;
for (const file of walk(root)) {
  const lines = readFileSync(file, 'utf8').split('\n');
  let inFence = false;
  let fenceLang = '';
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)```(\S*)/.exec(lines[i]);
    if (!m) continue;
    if (!inFence) {
      inFence = true;
      fenceLang = m[2];
      if (fenceLang !== 'mermaid') continue;
      blocks++;
      const where = `${relative(root, file)}:${i + 1}`;
      let j = i - 1;
      while (j >= 0 && lines[j].trim() === '') j--;
      if (j < 0 || !/^\*Figure: .+\*$/.test(lines[j].trim())) problems.push(`${where}: a mermaid block needs a "*Figure: ...*" caption line above it`);
      const first = (lines[i + 1] ?? '').trim();
      if (!TYPES.test(first)) problems.push(`${where}: unsupported or missing diagram type "${first}"`);
      if (first === 'sequenceDiagram') {
        for (let k = i + 2; k < lines.length && !/^\s*```/.test(lines[k]); k++) {
          if (lines[k].includes(';')) problems.push(`${relative(root, file)}:${k + 1}: ";" ends a statement in a sequence diagram, use "," instead`);
        }
      }
    } else {
      inFence = false;
    }
  }
}

if (problems.length) {
  console.error([...new Set(problems)].join('\n'));
  process.exit(1);
}
console.log(check ? `Diagrams OK: ${blocks} mermaid blocks, ${sources.size} shared sources.` : `Diagrams synced: ${written} file(s) updated, ${sources.size} shared sources, ${blocks} mermaid blocks.`);
