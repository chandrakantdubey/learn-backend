#!/usr/bin/env node
// Prints, per project and language, whether it is complete (reference passes, starter fails).
import { LANGUAGES, discoverProjects, runProject, toolchain } from './projects.mjs';

const langs = LANGUAGES.filter(toolchain);
console.log(`Project status (${langs.map((l) => l.name).join(', ')})`);
for (const project of discoverProjects()) {
  const cells = [];
  for (const lang of langs) {
    if (!project.languages.includes(lang)) { cells.push(`${lang.name}: -`); continue; }
    const ref = (await runProject(project, lang, 'reference')).code === 0;
    const starter = (await runProject(project, lang, 'starter')).code !== 0;
    cells.push(`${lang.name}: ${ref && starter ? 'done' : `reference ${ref ? 'passes' : 'FAILS'}, starter ${starter ? 'fails' : 'PASSES'}`}`);
  }
  console.log(`  ${project.name.padEnd(20)} ${cells.join('   ')}`);
}
