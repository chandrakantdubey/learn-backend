// Reads curriculum/handbook.json: the handbook parts in order, their chapters, and the lesson modules each part practices.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function loadHandbook() {
  const { parts } = JSON.parse(readFileSync(join(root, 'curriculum/handbook.json'), 'utf8'));
  return parts.map((p) => {
    const dir = join(root, 'curriculum', p.slug);
    const chapters = existsSync(dir)
      ? readdirSync(dir).filter((f) => /^\d\d-.+\.md$/.test(f)).sort().map((f) => {
        const src = `curriculum/${p.slug}/${f}`;
        const title = (readFileSync(join(root, src), 'utf8').match(/^#\s+(.+)$/m) || [, f])[1];
        return { file: f, src, title, number: Number(f.slice(0, 2)) };
      })
      : [];
    return { ...p, index: `curriculum/${p.slug}/README.md`, chapters };
  });
}

// The part page that carries a lesson module's table, or null.
export function partPageFor(module, handbook = loadHandbook()) {
  const part = handbook.find((p) => p.modules.includes(module));
  return part ? part.index : null;
}
