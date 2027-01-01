import { isDeepStrictEqual } from 'node:util';

function score(expect, output) {
  switch (expect?.type) {
    case 'exact':
      return output.trim() === expect.value;
    case 'contains': {
      const needles = Array.isArray(expect.value) ? expect.value : [expect.value];
      return needles.every((n) => output.toLowerCase().includes(String(n).toLowerCase()));
    }
    case 'regex':
      return new RegExp(expect.value).test(output);
    case 'json': {
      let data;
      try {
        data = JSON.parse(output);
      } catch {
        return false;
      }
      for (const key of String(expect.path).split('.')) {
        if (data === null || typeof data !== 'object' || !Object.hasOwn(data, key)) return false;
        data = data[key];
      }
      return isDeepStrictEqual(data, expect.value);
    }
    default:
      throw new Error('unknown expectation');
  }
}

export async function runEvals(cases, system) {
  const results = [];
  for (const c of cases) {
    try {
      const output = String(await system(c.input));
      results.push({ id: c.id, pass: score(c.expect, output), output });
    } catch (error) {
      results.push({ id: c.id, pass: false, output: '', error: error.message });
    }
  }
  const passed = results.filter((r) => r.pass).length;
  return { total: results.length, passed, failed: results.length - passed, passRate: results.length ? passed / results.length : 0, results };
}

export function compareRuns(baseline, current) {
  const before = new Map(baseline.results.map((r) => [r.id, r.pass]));
  const now = new Map(current.results.map((r) => [r.id, r.pass]));
  const regressions = [];
  const fixes = [];
  const added = [];
  for (const [id, pass] of now) {
    if (!before.has(id)) added.push(id);
    else if (before.get(id) && !pass) regressions.push(id);
    else if (!before.get(id) && pass) fixes.push(id);
  }
  const removed = [...before.keys()].filter((id) => !now.has(id));
  return { regressions, fixes, added, removed };
}

export function gate(current, baseline, { minPassRate = 0.9, maxRegressions = 0 } = {}) {
  const reasons = [];
  if (current.passRate < minPassRate) reasons.push(`pass rate ${current.passRate} is below ${minPassRate}`);
  if (baseline) {
    const { regressions } = compareRuns(baseline, current);
    if (regressions.length > maxRegressions) reasons.push(`regressions: ${regressions.join(', ')}`);
  }
  return { ok: reasons.length === 0, reasons };
}
