// Loads a project module from starter/ (default) or reference/ (PROJECT_TARGET=reference).
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function projectTarget() {
  return process.env.PROJECT_TARGET === 'reference' ? 'reference' : 'starter';
}

export async function loadProject(testUrl, file = 'index.mjs') {
  const projectDir = join(dirname(fileURLToPath(testUrl)), '..');
  return import(pathToFileURL(join(projectDir, projectTarget(), file)).href);
}
