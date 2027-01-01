import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../../tools/project.mjs';
const { CronError, parseCron, matches, nextRun, nextRuns, createScheduler } = await loadProject(import.meta.url);

const at = (iso) => new Date(iso);
const iso = (d) => (d ? d.toISOString().slice(0, 16) : d);
const range = (a, b, step = 1) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ parsing

test('parseCron: wildcards expand to the full ranges', () => {
  assert.deepEqual(parseCron('* * * * *'), {
    minutes: range(0, 59), hours: range(0, 23), daysOfMonth: range(1, 31), months: range(1, 12), daysOfWeek: range(0, 6), domStar: true, dowStar: true,
  });
});

test('parseCron: lists, ranges and names', () => {
  assert.deepEqual(parseCron('0,30 9-17 1,15 JAN-MAR MON-FRI'), {
    minutes: [0, 30], hours: range(9, 17), daysOfMonth: [1, 15], months: [1, 2, 3], daysOfWeek: [1, 2, 3, 4, 5], domStar: false, dowStar: false,
  });
  assert.deepEqual(parseCron('0 0 * mar,dec sun,sat').months, [3, 12]);
  assert.deepEqual(parseCron('0 0 * mar,dec sun,sat').daysOfWeek, [0, 6]);
  assert.deepEqual(parseCron('0 0 * * Wed').daysOfWeek, [3]);
});

test('parseCron: steps', () => {
  assert.deepEqual(parseCron('*/15 * * * *').minutes, [0, 15, 30, 45]);
  assert.deepEqual(parseCron('10-30/10 * * * *').minutes, [10, 20, 30]);
  assert.deepEqual(parseCron('5/20 * * * *').minutes, [5, 25, 45]);
  assert.deepEqual(parseCron('0 */6 * * *').hours, [0, 6, 12, 18]);
  assert.deepEqual(parseCron('0 0 */10 * *').daysOfMonth, [1, 11, 21, 31]);
  assert.deepEqual(parseCron('0 0 * */4 *').months, [1, 5, 9]);
  assert.deepEqual(parseCron('0 0 * * */2').daysOfWeek, [0, 2, 4, 6]);
  assert.deepEqual(parseCron('0,10-20/5,59 * * * *').minutes, [0, 10, 15, 20, 59]);
});

test('parseCron: Sunday is 0 or 7; duplicates collapse; output is sorted', () => {
  assert.deepEqual(parseCron('0 0 * * 7').daysOfWeek, [0]);
  assert.deepEqual(parseCron('0 0 * * 0,7').daysOfWeek, [0]);
  assert.deepEqual(parseCron('0 0 * * 5-7').daysOfWeek, [0, 5, 6]);
  assert.deepEqual(parseCron('30,5,30,5 * * * *').minutes, [5, 30]);
});

test('parseCron: day-of-month and day-of-week "star" flags', () => {
  const both = parseCron('0 0 13 * FRI');
  assert.deepEqual([both.domStar, both.dowStar], [false, false]);
  assert.deepEqual([parseCron('0 0 * * FRI').domStar, parseCron('0 0 * * FRI').dowStar], [true, false]);
  assert.deepEqual([parseCron('0 0 */2 * 1').domStar, parseCron('0 0 */2 * 1').dowStar], [true, false]);
});

test('parseCron: aliases and whitespace', () => {
  assert.deepEqual(parseCron('@hourly'), parseCron('0 * * * *'));
  assert.deepEqual(parseCron('@daily'), parseCron('0 0 * * *'));
  assert.deepEqual(parseCron('@MIDNIGHT'), parseCron('0 0 * * *'));
  assert.deepEqual(parseCron('@weekly'), parseCron('0 0 * * 0'));
  assert.deepEqual(parseCron('@monthly'), parseCron('0 0 1 * *'));
  assert.deepEqual(parseCron('@yearly'), parseCron('0 0 1 1 *'));
  assert.deepEqual(parseCron('@annually'), parseCron('0 0 1 1 *'));
  assert.deepEqual(parseCron('  0   12 \t * * 1  '), parseCron('0 12 * * 1'));
});

test('parseCron rejects invalid expressions with CronError', () => {
  const bad = [
    '', '   ', '* * * *', '* * * * * *', '60 * * * *', '* 24 * * *', '* * 0 * *', '* * 32 * *', '* * * 0 *', '* * * 13 *', '* * * * 8',
    '5-2 * * * *', '*/0 * * * *', '*/-1 * * * *', '*/1.5 * * * *', '1,,2 * * * *', ',1 * * * *', '1, * * * *', 'a * * * *', '1-2-3 * * * *',
    '*/2/3 * * * *', '@reboot', '@nope', '1- * * * *', '-5 * * * *', '* * * FOO *', '* * * * MONDAY', '* * * * JAN', '* * * MON *', '1-70 * * * *',
    '0 0 * * 9-10', '5/0 * * * *', '*/ * * * *',
  ];
  for (const expr of bad) assert.throws(() => parseCron(expr), (e) => e instanceof CronError, JSON.stringify(expr));
  for (const notString of [null, undefined, 5, {}]) assert.throws(() => parseCron(notString), CronError);
});

// ------------------------------------------------------------------ matching and next run

test('matches: the minute containing the date is tested in UTC', () => {
  assert.equal(matches('30 9 * * *', at('2024-03-10T09:30:45Z')), true);
  assert.equal(matches('30 9 * * *', at('2024-03-10T09:31:00Z')), false);
  assert.equal(matches('0 0 13 * FRI', at('2024-01-13T00:00:00Z')), true, 'the 13th, a Saturday');
  assert.equal(matches('0 0 13 * FRI', at('2024-01-12T00:00:00Z')), true, 'a Friday, the 12th');
  assert.equal(matches('0 0 13 * FRI', at('2024-01-14T00:00:00Z')), false);
  assert.equal(matches(parseCron('*/5 * * * *'), at('2024-01-01T00:10:00Z').getTime()), true);
});

test('nextRun: strictly after the starting minute, seconds dropped', () => {
  assert.equal(iso(nextRun('* * * * *', at('2024-01-01T12:00:30Z'))), '2024-01-01T12:01');
  assert.equal(iso(nextRun('* * * * *', at('2024-01-01T12:00:00Z'))), '2024-01-01T12:01');
  assert.equal(iso(nextRun('* * * * *', at('2024-01-01T12:00:59.999Z'))), '2024-01-01T12:01');
  assert.equal(nextRun('* * * * *', at('2024-01-01T12:00:30Z')).getUTCSeconds(), 0);
  assert.equal(nextRun('* * * * *', at('2024-01-01T12:00:30Z')).getUTCMilliseconds(), 0);
  assert.equal(nextRun('* * * * *', at('2024-01-01T12:00:30Z').getTime()) instanceof Date, true);
});

test('nextRun: minute and hour fields', () => {
  assert.equal(iso(nextRun('*/15 * * * *', at('2024-01-01T12:07:00Z'))), '2024-01-01T12:15');
  assert.equal(iso(nextRun('*/15 * * * *', at('2024-01-01T12:45:00Z'))), '2024-01-01T13:00');
  assert.equal(iso(nextRun('30 9 * * *', at('2024-01-01T10:00:00Z'))), '2024-01-02T09:30');
  assert.equal(iso(nextRun('30 9 * * *', at('2024-01-01T09:00:00Z'))), '2024-01-01T09:30');
  assert.equal(iso(nextRun('0 */6 * * *', at('2024-01-01T23:59:00Z'))), '2024-01-02T00:00');
  assert.equal(iso(nextRun('@hourly', at('2024-01-01T23:30:00Z'))), '2024-01-02T00:00');
});

test('nextRun: day, month and year rollovers', () => {
  assert.equal(iso(nextRun('0 0 1 * *', at('2024-01-15T00:00:00Z'))), '2024-02-01T00:00');
  assert.equal(iso(nextRun('0 0 1 * *', at('2024-12-31T23:59:59Z'))), '2025-01-01T00:00');
  assert.equal(iso(nextRun('@yearly', at('2024-06-01T00:00:00Z'))), '2025-01-01T00:00');
  assert.equal(iso(nextRun('0 0 * 3 *', at('2024-03-31T00:00:00Z'))), '2025-03-01T00:00');
  assert.equal(iso(nextRun('0 12 31 * *', at('2024-01-31T12:00:00Z'))), '2024-03-31T12:00', 'February has no 31st');
  assert.equal(iso(nextRun('0 0 31 * *', at('2024-04-01T00:00:00Z'))), '2024-05-31T00:00', 'April has no 31st');
});

test('nextRun: weekdays', () => {
  assert.equal(iso(nextRun('0 9 * * MON-FRI', at('2024-01-05T10:00:00Z'))), '2024-01-08T09:00', 'Friday 10:00 -> Monday');
  assert.equal(iso(nextRun('0 0 * * 0', at('2024-01-01T00:00:00Z'))), '2024-01-07T00:00');
  assert.equal(iso(nextRun('0 0 * * 7', at('2024-01-01T00:00:00Z'))), '2024-01-07T00:00');
  assert.equal(iso(nextRun('@weekly', at('2024-01-07T00:00:00Z'))), '2024-01-14T00:00');
});

test('nextRun: day-of-month OR day-of-week when both are restricted', () => {
  const runs = nextRuns('0 0 13 * FRI', at('2023-12-31T00:00:00Z'), 5).map(iso);
  assert.deepEqual(runs, ['2024-01-05T00:00', '2024-01-12T00:00', '2024-01-13T00:00', '2024-01-19T00:00', '2024-01-26T00:00']);
  assert.deepEqual(nextRuns('0 0 1,15 * *', at('2024-01-01T00:00:00Z'), 3).map(iso), ['2024-01-15T00:00', '2024-02-01T00:00', '2024-02-15T00:00']);
  // a field that starts with * is "unrestricted" for this rule, so */10 in day-of-month leaves only Mondays
  assert.deepEqual(nextRuns('0 0 */10 * MON', at('2024-01-01T00:00:00Z'), 4).map(iso), ['2024-01-08T00:00', '2024-01-15T00:00', '2024-01-22T00:00', '2024-01-29T00:00']);
});

test('nextRun: leap days and impossible dates', () => {
  assert.equal(iso(nextRun('0 0 29 2 *', at('2024-03-01T00:00:00Z'))), '2028-02-29T00:00');
  assert.equal(iso(nextRun('0 0 29 2 *', at('2024-01-01T00:00:00Z'))), '2024-02-29T00:00');
  assert.equal(nextRun('0 0 30 2 *', at('2024-01-01T00:00:00Z')), null);
  assert.equal(nextRun('0 0 31 4 *', at('2024-01-01T00:00:00Z')), null);
});

test('nextRun: skips ahead instead of scanning every minute', () => {
  let started = performance.now();
  assert.equal(iso(nextRun('0 0 29 2 *', at('2096-03-01T00:00:00Z'))), '2104-02-29T00:00', 'the year 2100 is not a leap year');
  assert.equal(nextRun('0 0 30 2 *', at('2024-01-01T00:00:00Z')), null);
  started = performance.now() - started;
  assert.ok(started < 200, `took ${Math.round(started)} ms`);
  const t0 = performance.now();
  let cursor = at('2024-01-01T00:00:00Z');
  for (let i = 0; i < 10_000; i++) cursor = nextRun('*/5 * * * *', cursor);
  assert.equal(iso(cursor), '2024-02-04T17:20');
  assert.ok(performance.now() - t0 < 1500, `10,000 calls took ${Math.round(performance.now() - t0)} ms`);
});

test('nextRuns returns consecutive runs; stops early when there are none', () => {
  assert.deepEqual(nextRuns('*/20 * * * *', at('2024-01-01T00:00:00Z'), 4).map(iso), ['2024-01-01T00:20', '2024-01-01T00:40', '2024-01-01T01:00', '2024-01-01T01:20']);
  assert.deepEqual(nextRuns('0 0 30 2 *', at('2024-01-01T00:00:00Z'), 3), []);
  assert.deepEqual(nextRuns('* * * * *', at('2024-01-01T00:00:00Z'), 0), []);
});

// ------------------------------------------------------------------ scheduler

function setup(startIso = '2024-01-01T12:00:30Z') {
  const clock = { t: at(startIso).getTime() };
  const scheduler = createScheduler({ now: () => clock.t });
  const set = (isoString) => { clock.t = at(isoString).getTime(); };
  return { scheduler, clock, set, advance: (ms) => { clock.t += ms; } };
}

test('a job runs when it becomes due, with the scheduled and current times', async () => {
  const { scheduler, set } = setup();
  const calls = [];
  scheduler.schedule('every-minute', '* * * * *', (info) => { calls.push({ scheduledFor: iso(info.scheduledFor), now: info.now.toISOString() }); });
  assert.deepEqual(scheduler.list().map((j) => [j.name, j.expression, iso(j.nextRun), j.runs]), [['every-minute', '* * * * *', '2024-01-01T12:01', 0]]);
  await scheduler.tick();
  assert.equal(calls.length, 0, 'not due yet');
  set('2024-01-01T12:01:05Z');
  await scheduler.tick();
  assert.deepEqual(calls, [{ scheduledFor: '2024-01-01T12:01', now: '2024-01-01T12:01:05.000Z' }]);
  const [job] = scheduler.list();
  assert.deepEqual([iso(job.nextRun), iso(job.lastRun), job.runs, job.failures, job.skipped, job.running, job.lastError], ['2024-01-01T12:02', '2024-01-01T12:01', 1, 0, 0, false, null]);
});

test('ticking repeatedly within the same minute never runs a job twice', async () => {
  const { scheduler, set } = setup();
  let runs = 0;
  scheduler.schedule('job', '* * * * *', () => { runs++; });
  set('2024-01-01T12:01:00Z');
  for (let i = 0; i < 5; i++) await scheduler.tick();
  assert.equal(runs, 1);
  set('2024-01-01T12:01:59Z');
  await scheduler.tick();
  assert.equal(runs, 1);
  set('2024-01-01T12:02:00Z');
  await scheduler.tick();
  assert.equal(runs, 2);
});

test('missed runs coalesce into a single run (no catch-up)', async () => {
  const { scheduler, set } = setup();
  const seen = [];
  scheduler.schedule('job', '* * * * *', ({ scheduledFor }) => { seen.push(iso(scheduledFor)); });
  set('2024-01-01T12:10:10Z');
  await scheduler.tick();
  assert.deepEqual(seen, ['2024-01-01T12:01']);
  assert.equal(iso(scheduler.list()[0].nextRun), '2024-01-01T12:11');
  await scheduler.tick();
  assert.equal(seen.length, 1);
});

test('a clock that moves backwards does not cause duplicate runs', async () => {
  const { scheduler, set } = setup();
  let runs = 0;
  scheduler.schedule('job', '* * * * *', () => { runs++; });
  set('2024-01-01T12:05:00Z');
  await scheduler.tick();
  assert.equal(runs, 1);
  set('2024-01-01T12:03:00Z');
  await scheduler.tick();
  assert.equal(runs, 1);
  set('2024-01-01T12:05:40Z');
  await scheduler.tick();
  assert.equal(runs, 1, '12:05 already ran');
  set('2024-01-01T12:06:00Z');
  await scheduler.tick();
  assert.equal(runs, 2);
});

test('jobs due in the same tick start concurrently, in registration order', async () => {
  const { scheduler, set } = setup();
  const log = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  scheduler.schedule('a', '* * * * *', async () => { log.push('a start'); await gate; log.push('a end'); });
  scheduler.schedule('b', '* * * * *', async () => { log.push('b start'); await gate; log.push('b end'); });
  scheduler.schedule('later', '5 * * * *', () => { log.push('later'); });
  set('2024-01-01T12:01:00Z');
  const ticking = scheduler.tick();
  await sleep(10);
  assert.deepEqual(log, ['a start', 'b start']);
  assert.deepEqual(scheduler.list().map((j) => j.running), [true, true, false]);
  release();
  await ticking;
  assert.deepEqual(log, ['a start', 'b start', 'a end', 'b end']);
  assert.deepEqual(scheduler.list().map((j) => j.running), [false, false, false]);
});

test('a job that is still running when it is due again is skipped unless overlap is allowed', async () => {
  const { scheduler, set } = setup();
  const gates = [];
  const started = { strict: 0, overlapping: 0 };
  const slow = (key) => () => { started[key]++; return new Promise((r) => gates.push(r)); };
  scheduler.schedule('strict', '* * * * *', slow('strict'));
  scheduler.schedule('overlapping', '* * * * *', slow('overlapping'), { overlap: true });
  set('2024-01-01T12:01:00Z');
  const first = scheduler.tick();
  set('2024-01-01T12:02:00Z');
  const second = scheduler.tick();
  await sleep(10);
  assert.deepEqual(started, { strict: 1, overlapping: 2 });
  const [strict, overlapping] = scheduler.list();
  assert.deepEqual([strict.skipped, strict.runs, overlapping.skipped, overlapping.runs], [1, 1, 0, 2]);
  assert.equal(iso(strict.nextRun), '2024-01-01T12:03', 'a skipped run still advances the schedule');
  for (const release of gates) release();
  await Promise.all([first, second]);
  set('2024-01-01T12:03:00Z');
  const third = scheduler.tick();
  await sleep(10);
  assert.equal(started.strict, 2, 'runs again once the previous run has finished');
  for (const release of gates) release();
  await third;
});

test('failing jobs are recorded, never thrown, and keep their schedule', async () => {
  const { scheduler, set } = setup();
  const ok = [];
  scheduler.schedule('sync-throw', '* * * * *', () => { throw new Error('boom'); });
  scheduler.schedule('async-reject', '* * * * *', async () => { await sleep(1); throw new TypeError('later boom'); });
  scheduler.schedule('weird', '* * * * *', () => Promise.reject('just a string'));
  scheduler.schedule('healthy', '* * * * *', () => { ok.push(1); });
  set('2024-01-01T12:01:00Z');
  await scheduler.tick();
  set('2024-01-01T12:02:00Z');
  await assert.doesNotReject(scheduler.tick());
  const jobs = Object.fromEntries(scheduler.list().map((j) => [j.name, j]));
  assert.deepEqual([jobs['sync-throw'].failures, jobs['sync-throw'].lastError, jobs['sync-throw'].runs], [2, 'boom', 2]);
  assert.deepEqual([jobs['async-reject'].failures, jobs['async-reject'].lastError], [2, 'later boom']);
  assert.equal(jobs.weird.lastError, 'just a string');
  assert.deepEqual([jobs.healthy.failures, jobs.healthy.lastError, ok.length], [0, null, 2]);
  assert.equal(jobs['sync-throw'].running, false, 'a failed job is not stuck in the running state');
});

test('schedule validates names and expressions; unschedule removes jobs', async () => {
  const { scheduler, set } = setup();
  let runs = 0;
  scheduler.schedule('job', '* * * * *', () => { runs++; });
  assert.throws(() => scheduler.schedule('job', '* * * * *', () => {}), (e) => e instanceof Error && !(e instanceof CronError));
  assert.throws(() => scheduler.schedule('bad', '61 * * * *', () => {}), CronError);
  assert.deepEqual(scheduler.list().map((j) => j.name), ['job']);
  assert.equal(scheduler.unschedule('job'), true);
  assert.equal(scheduler.unschedule('job'), false);
  set('2024-01-01T12:05:00Z');
  await scheduler.tick();
  assert.equal(runs, 0);
  scheduler.schedule('job', '@hourly', () => { runs++; });
  set('2024-01-01T13:00:00Z');
  await scheduler.tick();
  assert.equal(runs, 1);
});

test('jobs that can never run have no next run and never fire', async () => {
  const { scheduler, set } = setup();
  let runs = 0;
  scheduler.schedule('never', '0 0 30 2 *', () => { runs++; });
  assert.equal(scheduler.list()[0].nextRun, null);
  set('2030-01-01T00:00:00Z');
  await scheduler.tick();
  assert.equal(runs, 0);
});

test('unscheduling a running job lets it finish but never starts it again', async () => {
  const { scheduler, set } = setup();
  let finished = false;
  let release;
  scheduler.schedule('job', '* * * * *', () => new Promise((r) => { release = () => { finished = true; r(); }; }));
  set('2024-01-01T12:01:00Z');
  const ticking = scheduler.tick();
  await sleep(5);
  scheduler.unschedule('job');
  release();
  await ticking;
  assert.equal(finished, true);
  set('2024-01-01T12:02:00Z');
  await scheduler.tick();
  assert.deepEqual(scheduler.list(), []);
});

test('start() ticks on a timer and stop() halts it', async () => {
  const { scheduler, clock } = setup();
  let runs = 0;
  scheduler.schedule('job', '* * * * *', () => { runs++; });
  scheduler.start({ intervalMs: 10 });
  await sleep(40);
  assert.equal(runs, 0);
  clock.t = at('2024-01-01T12:01:00Z').getTime();
  await sleep(60);
  assert.equal(runs, 1);
  scheduler.stop();
  clock.t = at('2024-01-01T12:02:00Z').getTime();
  await sleep(60);
  assert.equal(runs, 1);
  scheduler.stop();
});
