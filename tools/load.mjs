// Loads the learner's exercise.mjs, or solution.mjs when SOLUTIONS=1.
// Used by every lesson's test.mjs so the same tests grade both files.
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export async function load(testUrl) {
  const dir = dirname(fileURLToPath(testUrl));
  const file = process.env.SOLUTIONS === '1' ? 'solution.mjs' : 'exercise.mjs';
  return import(pathToFileURL(join(dir, file)).href);
}
