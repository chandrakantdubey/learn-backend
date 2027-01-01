import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../../../../tools/load.mjs';
const { littlesLaw, poolSize, mm1, simulateQueue } = await load(import.meta.url);

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("little's law", () => {
  assert.equal(littlesLaw({ arrivalRate: 200, timeInSystem: 0.05 }), 10);
});

test('pool size covers the load plus headroom', () => {
  assert.equal(poolSize({ requestsPerSecond: 200, secondsPerRequest: 0.05 }), 10);
  assert.equal(poolSize({ requestsPerSecond: 200, secondsPerRequest: 0.05, headroom: 0.25 }), 13);
  assert.equal(poolSize({ requestsPerSecond: 30, secondsPerRequest: 0.1 }), 3);
});

test('m/m/1 formulas', () => {
  const r = mm1({ arrivalRate: 50, serviceRate: 100 });
  assert.equal(r.stable, true);
  close(r.utilization, 0.5);
  close(r.avgInSystem, 1);
  close(r.avgTimeInSystem, 0.02);
  close(r.avgWait, 0.01);
});

test('latency explodes near saturation and the queue is unstable at or above 1', () => {
  const at90 = mm1({ arrivalRate: 90, serviceRate: 100 });
  const at99 = mm1({ arrivalRate: 99, serviceRate: 100 });
  close(at90.avgTimeInSystem / 0.01, 10);
  close(at99.avgTimeInSystem / 0.01, 100);
  assert.equal(mm1({ arrivalRate: 100, serviceRate: 100 }).stable, false);
  assert.equal(mm1({ arrivalRate: 120, serviceRate: 100 }).stable, false);
});

test('simulateQueue is a FIFO single server', () => {
  const r = simulateQueue({ arrivals: [0, 1, 2, 10], services: [5, 1, 1, 1] });
  assert.deepEqual(r.waits, [0, 4, 4, 0]);
  assert.deepEqual(r.departures, [5, 6, 7, 11]);
});

test('simulation matches the m/m/1 prediction with a seeded generator', () => {
  let seed = 12345;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) + 1) / 4294967297;
  const exp = (rate) => -Math.log(rand()) / rate;
  const n = 100000;
  const arrivals = [];
  const services = [];
  let t = 0;
  for (let i = 0; i < n; i++) {
    t += exp(50);
    arrivals.push(t);
    services.push(exp(100));
  }
  const { waits } = simulateQueue({ arrivals, services });
  const avgWait = waits.reduce((a, b) => a + b, 0) / n;
  assert.ok(Math.abs(avgWait - 0.01) < 0.002, `avg wait ${avgWait}`);
});
