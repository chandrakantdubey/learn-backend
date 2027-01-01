export class CronError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CronError';
  }
}

const ALIASES = {
  '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *',
};
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const FIELDS = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: MONTHS, nameBase: 1 },
  { name: 'day of week', min: 0, max: 7, names: DAYS, nameBase: 0 },
];

function value(text, field) {
  if (/^\d+$/.test(text)) {
    const n = Number(text);
    if (n < field.min || n > field.max) throw new CronError(`${field.name}: ${n} is outside ${field.min}-${field.max}`);
    return n;
  }
  const idx = field.names?.indexOf(text.toUpperCase()) ?? -1;
  if (idx === -1) throw new CronError(`${field.name}: invalid value "${text}"`);
  return idx + field.nameBase;
}

function parseField(text, field) {
  const out = new Set();
  if (text === '') throw new CronError(`${field.name}: empty field`);
  for (const item of text.split(',')) {
    if (item === '') throw new CronError(`${field.name}: empty list item`);
    const [rangePart, stepPart, ...extra] = item.split('/');
    if (extra.length) throw new CronError(`${field.name}: too many "/" in "${item}"`);
    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart) || Number(stepPart) < 1) throw new CronError(`${field.name}: invalid step "${stepPart}"`);
      step = Number(stepPart);
    }
    let lo;
    let hi;
    if (rangePart === '*') {
      lo = field.min;
      hi = field.name === 'day of week' ? 6 : field.max;
    } else if (rangePart.includes('-')) {
      const [a, b, ...more] = rangePart.split('-');
      if (more.length || a === '' || b === undefined || b === '') throw new CronError(`${field.name}: invalid range "${rangePart}"`);
      lo = value(a, field);
      hi = value(b, field);
      if (lo > hi) throw new CronError(`${field.name}: inverted range "${rangePart}"`);
    } else {
      lo = value(rangePart, field);
      hi = stepPart !== undefined ? (field.name === 'day of week' ? 6 : field.max) : lo;
    }
    for (let v = lo; v <= hi; v += step) out.add(field.name === 'day of week' && v === 7 ? 0 : v);
  }
  return [...out].sort((a, b) => a - b);
}

export function parseCron(expression) {
  if (typeof expression !== 'string') throw new CronError('expression must be a string');
  let text = expression.trim();
  if (text.startsWith('@')) {
    if (!Object.hasOwn(ALIASES, text.toLowerCase())) throw new CronError(`unknown alias ${text}`);
    text = ALIASES[text.toLowerCase()];
  }
  const parts = text.split(/\s+/);
  if (parts.length !== 5) throw new CronError(`expected 5 fields, got ${parts.length}`);
  const [minutes, hours, daysOfMonth, months, daysOfWeek] = parts.map((p, i) => parseField(p, FIELDS[i]));
  return { minutes, hours, daysOfMonth, months, daysOfWeek, domStar: parts[2].startsWith('*'), dowStar: parts[4].startsWith('*') };
}

const toParsed = (e) => (typeof e === 'string' ? parseCron(e) : e);
const toMs = (d) => (d instanceof Date ? d.getTime() : d);

function dayMatches(p, y, m, d) {
  const dow = new Date(Date.UTC(y, m, d)).getUTCDay();
  const domOk = p.daysOfMonth.includes(d);
  const dowOk = p.daysOfWeek.includes(dow);
  if (p.domStar && p.dowStar) return true;
  if (p.domStar) return dowOk;
  if (p.dowStar) return domOk;
  return domOk || dowOk;
}

export function matches(expression, date) {
  const p = toParsed(expression);
  const t = new Date(toMs(date));
  return p.minutes.includes(t.getUTCMinutes()) && p.hours.includes(t.getUTCHours()) && p.months.includes(t.getUTCMonth() + 1)
    && dayMatches(p, t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
}

export function nextRun(expression, from) {
  const p = toParsed(expression);
  const fromMs = toMs(from);
  let t = new Date(Math.floor(fromMs / 60_000) * 60_000 + 60_000);
  const limit = t.getUTCFullYear() + 12;
  while (t.getUTCFullYear() <= limit) {
    const y = t.getUTCFullYear();
    const mo = t.getUTCMonth();
    const d = t.getUTCDate();
    const h = t.getUTCHours();
    const mi = t.getUTCMinutes();
    if (!p.months.includes(mo + 1)) { t = new Date(Date.UTC(y, mo + 1, 1)); continue; }
    if (!dayMatches(p, y, mo, d)) { t = new Date(Date.UTC(y, mo, d + 1)); continue; }
    if (!p.hours.includes(h)) { t = new Date(Date.UTC(y, mo, d, h + 1)); continue; }
    if (!p.minutes.includes(mi)) { t = new Date(Date.UTC(y, mo, d, h, mi + 1)); continue; }
    return t;
  }
  return null;
}

export function nextRuns(expression, from, count) {
  const p = toParsed(expression);
  const out = [];
  let cursor = toMs(from);
  while (out.length < count) {
    const next = nextRun(p, cursor);
    if (!next) break;
    out.push(next);
    cursor = next.getTime();
  }
  return out;
}

export function createScheduler({ now = Date.now } = {}) {
  const jobs = new Map();
  let timer = null;

  return {
    schedule(name, expression, fn, { overlap = false } = {}) {
      if (jobs.has(name)) throw new Error(`job ${name} already exists`);
      const parsed = parseCron(expression);
      jobs.set(name, { name, expression, parsed, fn, overlap, next: nextRun(parsed, now()), running: 0, lastRun: null, lastError: null, runs: 0, failures: 0, skipped: 0 });
    },

    unschedule(name) {
      return jobs.delete(name);
    },

    async tick() {
      const current = now();
      const started = [];
      for (const job of [...jobs.values()]) {
        if (!job.next || job.next.getTime() > current) continue;
        const scheduledFor = job.next;
        job.next = nextRun(job.parsed, Math.max(current, scheduledFor.getTime()));
        if (job.running > 0 && !job.overlap) { job.skipped++; continue; }
        job.running++;
        job.runs++;
        job.lastRun = scheduledFor;
        started.push((async () => {
          try {
            await job.fn({ scheduledFor, now: new Date(current) });
          } catch (err) {
            job.failures++;
            job.lastError = String(err?.message ?? err);
          } finally {
            job.running--;
          }
        })());
      }
      await Promise.all(started);
    },

    list() {
      return [...jobs.values()].map((j) => ({
        name: j.name, expression: j.expression, nextRun: j.next, running: j.running > 0, lastRun: j.lastRun,
        lastError: j.lastError, runs: j.runs, failures: j.failures, skipped: j.skipped,
      }));
    },

    start({ intervalMs = 1000 } = {}) {
      if (!timer) timer = setInterval(() => this.tick(), intervalMs);
    },

    stop() {
      clearInterval(timer);
      timer = null;
    },
  };
}
