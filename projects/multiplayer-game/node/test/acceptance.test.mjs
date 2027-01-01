import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { loadProject } from '../../../../tools/project.mjs';
const { CONFIG, createRng, createWorld, createGameServer } = await loadProject(import.meta.url);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

// ------------------------------------------------------------------ rng

function referenceMulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('createRng is mulberry32: deterministic, in range, seed dependent', () => {
  const ref = referenceMulberry32(12345);
  const rng = createRng(12345);
  for (let i = 0; i < 1000; i++) assert.equal(rng.next(), ref());
  const a = createRng(1);
  const b = createRng(1);
  const c = createRng(2);
  const as = Array.from({ length: 10 }, () => a.next());
  assert.deepEqual(as, Array.from({ length: 10 }, () => b.next()));
  assert.notDeepEqual(as, Array.from({ length: 10 }, () => c.next()));
  const ints = Array.from({ length: 500 }, () => createRng(7).int(10));
  assert.ok(ints.every((n) => Number.isInteger(n) && n >= 0 && n < 10));
  const r = createRng(9);
  assert.equal(new Set(Array.from({ length: 500 }, () => r.int(6))).size, 6);
});

// ------------------------------------------------------------------ world: joining and movement

const world = (options = {}) => createWorld({ width: 1000, height: 1000, seed: 1, tickMs: 50, ...options });
const me = (w, id) => w.snapshot(id).you;

test('join: explicit spawn, random spawn within margins, duplicate ids rejected', () => {
  const w = world();
  w.join('a', 'ann', { x: 100, y: 200 });
  assert.deepEqual(me(w, 'a'), { id: 'a', name: 'ann', x: 100, y: 200, hp: 100, score: 0, alive: true, ackSeq: 0 });
  for (let i = 0; i < 30; i++) {
    w.join(`r${i}`, `r${i}`);
    const { x, y } = me(w, `r${i}`);
    assert.ok(x >= 50 && x < 950 && y >= 50 && y < 950 && Number.isInteger(x) && Number.isInteger(y), `spawn ${x},${y}`);
  }
  assert.throws(() => w.join('a', 'again'), Error);
  assert.throws(() => w.snapshot('nobody'), Error);
});

test('random spawns come from the seeded RNG', () => {
  const rng = createRng(5);
  const w = world({ seed: 5 });
  w.join('a', 'a');
  assert.deepEqual([me(w, 'a').x, me(w, 'a').y], [50 + rng.int(900), 50 + rng.int(900)]);
});

test('movement intent persists across ticks and 10 units per tick at full speed', () => {
  const w = world();
  w.join('a', 'a', { x: 100, y: 100 });
  assert.deepEqual(w.input('a', { seq: 1, dx: 1, dy: 0 }), { accepted: true });
  w.tick();
  assert.deepEqual([me(w, 'a').x, me(w, 'a').y], [110, 100]);
  w.tick(); w.tick();
  assert.equal(me(w, 'a').x, 130);
  w.input('a', { seq: 2, dx: 0, dy: -1 });
  w.tick();
  assert.deepEqual([me(w, 'a').x, me(w, 'a').y], [130, 90]);
  w.input('a', { seq: 3, dx: 0, dy: 0 });
  w.tick();
  assert.deepEqual([me(w, 'a').x, me(w, 'a').y], [130, 90]);
  assert.equal(me(w, 'a').ackSeq, 3);
  assert.equal(w.snapshot('a').tick, 5);
});

test('speed scales with tickMs', () => {
  const w = world({ tickMs: 100 });
  w.join('a', 'a', { x: 0, y: 0 });
  w.input('a', { seq: 1, dx: 1, dy: 0 });
  w.tick();
  assert.equal(me(w, 'a').x, 20);
});

test('anti-cheat: oversized vectors are clamped, diagonals are normalized, partial vectors are proportional', () => {
  const w = world();
  w.join('big', 'big', { x: 500, y: 500 });
  w.join('diag', 'diag', { x: 500, y: 500 });
  w.join('half', 'half', { x: 500, y: 500 });
  w.input('big', { seq: 1, dx: 50, dy: 0 });
  w.input('diag', { seq: 1, dx: 1, dy: 1 });
  w.input('half', { seq: 1, dx: 0.5, dy: 0 });
  w.tick();
  assert.equal(me(w, 'big').x, 510);
  const d = me(w, 'diag');
  assert.ok(near(Math.hypot(d.x - 500, d.y - 500), 10), `moved ${Math.hypot(d.x - 500, d.y - 500)}`);
  assert.ok(near(d.x, 500 + 10 / Math.SQRT2));
  assert.equal(me(w, 'half').x, 505);
});

test('players cannot leave the world', () => {
  const w = world();
  w.join('a', 'a', { x: 995, y: 5 });
  w.input('a', { seq: 1, dx: 1, dy: -1 });
  for (let i = 0; i < 5; i++) w.tick();
  assert.deepEqual([me(w, 'a').x, me(w, 'a').y], [1000, 0]);
});

test('input validation: stale seq, non-finite numbers, bad aim, unknown player', () => {
  const w = world();
  w.join('a', 'a', { x: 100, y: 100 });
  assert.equal(w.input('a', { seq: 5, dx: 1, dy: 0 }).accepted, true);
  for (const bad of [{ seq: 5, dx: 0, dy: 1 }, { seq: 4, dx: 0, dy: 1 }, { seq: 1.5, dx: 0, dy: 1 }, { seq: '9', dx: 0, dy: 1 }, { dx: 0, dy: 1 }, { seq: 6, dx: NaN, dy: 0 }, { seq: 6, dx: 0, dy: Infinity }, { seq: 6, dx: '1', dy: 0 }, { seq: 6, dx: 1, dy: 0, shoot: { x: 0, y: 0 } }, { seq: 6, dx: 1, dy: 0, shoot: { x: NaN, y: 1 } }, { seq: 6, dx: 1, dy: 0, shoot: 'up' }, { seq: 6, dx: 1, dy: 0, shoot: { x: 1 } }, null]) {
    const r = w.input('a', bad);
    assert.equal(r.accepted, false, JSON.stringify(bad));
    assert.equal(typeof r.reason, 'string');
  }
  assert.equal(me(w, 'a').ackSeq, 5, 'rejected inputs change nothing');
  w.tick();
  assert.equal(me(w, 'a').x, 110, 'the earlier accepted intent still applies');
  assert.equal(w.input('ghost', { seq: 1, dx: 0, dy: 0 }).accepted, false);
  assert.equal(w.input('a', { seq: 6 }).accepted, true, 'missing dx/dy mean no movement');
  w.tick();
  assert.equal(me(w, 'a').x, 110);
});

// ------------------------------------------------------------------ world: shooting

test('a shot creates a bullet that travels 25 units per tick', () => {
  const w = world();
  w.join('a', 'a', { x: 100, y: 100 });
  w.input('a', { seq: 1, dx: 0, dy: 0, shoot: { x: 3, y: 0 } });
  w.tick();
  const [b] = w.snapshot('a').bullets;
  assert.deepEqual([b.owner, b.x, b.y], ['a', 125, 100]);
  w.tick();
  assert.equal(w.snapshot('a').bullets[0].x, 150);
  assert.equal(w.snapshot('a').bullets.length, 1);
});

test('aim is normalized: diagonal shots travel 25 units per tick', () => {
  const w = world();
  w.join('a', 'a', { x: 100, y: 100 });
  w.input('a', { seq: 1, shoot: { x: 1, y: 1 } });
  w.tick();
  const [b] = w.snapshot('a').bullets;
  assert.ok(near(Math.hypot(b.x - 100, b.y - 100), 25));
});

test('a shot intent fires once; the cooldown blocks rapid fire', () => {
  const w = world();
  w.join('a', 'a', { x: 100, y: 500 });
  const count = () => w.snapshot('a').bullets.length;
  w.input('a', { seq: 1, shoot: { x: 1, y: 0 } });
  w.tick();
  w.tick();
  assert.equal(count(), 1, 'one shot per input');
  let seq = 2;
  for (let tick = 3; tick <= 5; tick++) { w.input('a', { seq: seq++, shoot: { x: 1, y: 0 } }); w.tick(); }
  assert.equal(count(), 1, 'ticks 3-5 are inside the cooldown that began on tick 1');
  w.input('a', { seq: seq++, shoot: { x: 1, y: 0 } });
  w.tick(); // tick 6: 6 - 1 >= 5
  assert.equal(count(), 2);
});

test('bullets expire at the world edge and after 40 ticks', () => {
  const w = world();
  w.join('a', 'a', { x: 900, y: 500 });
  w.input('a', { seq: 1, shoot: { x: 1, y: 0 } });
  for (let i = 0; i < 4; i++) w.tick();
  assert.equal(w.snapshot('a').bullets.length, 1);
  w.tick();
  assert.equal(w.snapshot('a').bullets.length, 0, 'left the world at x > 1000');

  const big = world({ width: 5000, height: 5000 });
  big.join('a', 'a', { x: 100, y: 100 });
  big.input('a', { seq: 1, shoot: { x: 1, y: 0 } });
  for (let i = 0; i < 39; i++) big.tick();
  assert.equal(big.state().bullets.length, 1, 'alive after 39 ticks');
  big.tick();
  assert.equal(big.state().bullets.length, 0, 'gone after 40');
});

test('dead or absent shooters do not fire', () => {
  const w = world();
  w.join('a', 'a', { x: 100, y: 100 });
  w.input('a', { seq: 1, shoot: { x: 1, y: 0 } });
  w.leave('a');
  w.tick();
  assert.equal(w.state().bullets.length, 0);
});

// ------------------------------------------------------------------ world: hits, death, respawn

function duel() {
  const w = world();
  w.join('shooter', 'shooter', { x: 100, y: 100 });
  w.join('target', 'target', { x: 160, y: 100 });
  return w;
}
const hp = (w, id) => w.snapshot('shooter').players.find((p) => p.id === id)?.hp;

test('a bullet hits when its path passes within the player radius (segment test, no tunnelling)', () => {
  const w = duel();
  w.input('shooter', { seq: 1, shoot: { x: 1, y: 0 } });
  w.tick(); // bullet 100 -> 125
  assert.equal(hp(w, 'target'), 100);
  w.tick(); // 125 -> 150, closest approach to x=160 is 10 away
  assert.equal(hp(w, 'target'), 75);
  assert.equal(w.snapshot('shooter').bullets.length, 0, 'the bullet is consumed');

  const tunnel = world();
  tunnel.join('s', 's', { x: 100, y: 100 });
  tunnel.join('t', 't', { x: 137, y: 100 });
  tunnel.input('s', { seq: 1, shoot: { x: 1, y: 0 } });
  tunnel.tick(); // 100 -> 125: 12 away from 137
  assert.equal(tunnel.snapshot('s').players[0].hp, 75, 'the first segment already passes within 15 of x=137');
});

test('near misses and the owner\'s own bullets do nothing', () => {
  const w = world();
  w.join('s', 's', { x: 100, y: 100 });
  w.join('t', 't', { x: 200, y: 140 });
  w.input('s', { seq: 1, shoot: { x: 1, y: 0 } });
  for (let i = 0; i < 12; i++) w.tick();
  assert.equal(w.snapshot('s').players[0].hp, 100);
  assert.equal(me(w, 's').hp, 100);
});

test('only the nearest player along the path is hit, and the bullet is spent', () => {
  const w = world();
  w.join('s', 's', { x: 100, y: 100 });
  w.join('far', 'far', { x: 150, y: 100 });
  w.join('close', 'close', { x: 130, y: 100 });
  w.input('s', { seq: 1, shoot: { x: 1, y: 0 } });
  w.tick();
  w.tick();
  const players = Object.fromEntries(w.snapshot('s').players.map((p) => [p.id, p.hp]));
  assert.deepEqual(players, { far: 100, close: 75 });
});

function fight(w, shots = 4) {
  // shoot every tick; the 5 tick cooldown spaces the bullets
  let seq = 1;
  for (let tick = 0; tick < shots * 5 + 6; tick++) { w.input('shooter', { seq: seq++, shoot: { x: 1, y: 0 } }); w.tick(); }
}

test('four hits kill: the shooter scores, the victim is dead and cannot be hit again', () => {
  const w = duel();
  fight(w, 4);
  const target = w.snapshot('shooter').players.find((p) => p.id === 'target');
  assert.deepEqual([target.hp, target.alive], [0, false]);
  assert.equal(me(w, 'shooter').score, 1);
  assert.equal(w.snapshot('shooter').leaderboard[0].name, 'shooter');
  assert.equal(w.snapshot('target').you.score, 0);
});

test('dead players do not move or shoot; they respawn 40 ticks later at full health', () => {
  const w = duel();
  fight(w, 4);
  w.input('target', { seq: 1, dx: 1, dy: 0, shoot: { x: -1, y: 0 } });
  const before = me(w, 'target');
  w.tick();
  assert.deepEqual([me(w, 'target').x, me(w, 'target').y], [before.x, before.y]);
  assert.equal(w.state().bullets.filter((b) => b.owner === 'target').length, 0);
  assert.equal(me(w, 'target').alive, false);
  for (let i = 0; i < 50; i++) w.tick();
  const back = me(w, 'target');
  assert.equal(back.alive, true);
  assert.equal(back.hp, 100);
});

test('respawn happens exactly RESPAWN_TICKS after death, at an RNG position', () => {
  const w = world({ seed: 3 });
  w.join('s', 's', { x: 100, y: 100 });
  w.join('t', 't', { x: 160, y: 100 });
  let seq = 1;
  let deathTick = null;
  for (let i = 0; i < 80 && deathTick === null; i++) {
    w.input('s', { seq: seq++, shoot: { x: 1, y: 0 } });
    w.tick();
    if (!w.snapshot('t').you.alive) deathTick = w.snapshot('t').tick;
  }
  assert.ok(deathTick);
  for (let i = 0; i < CONFIG.RESPAWN_TICKS - 1; i++) { w.tick(); assert.equal(w.snapshot('t').you.alive, false, `still dead at +${i + 1}`); }
  w.tick();
  const t = w.snapshot('t').you;
  assert.equal(t.alive, true);
  assert.ok(t.x >= 50 && t.x < 950 && t.y >= 50 && t.y < 950);
});

test('scores accumulate and the leaderboard is sorted by score, then name, limited to five', () => {
  const w = world();
  for (const [i, name] of ['zed', 'amy', 'bob', 'cat', 'dan', 'eve', 'fay'].entries()) w.join(`p${i}`, name, { x: 100 + i * 100, y: 900 });
  const board = w.snapshot('p0').leaderboard;
  assert.deepEqual(board.map((e) => e.name), ['amy', 'bob', 'cat', 'dan', 'eve']);
  assert.equal(board.length, 5);
});

// ------------------------------------------------------------------ world: interest management

test('snapshots contain only entities inside the view radius', () => {
  const w = world();
  w.join('me', 'me', { x: 500, y: 500 });
  w.join('close', 'close', { x: 799, y: 500 }); // 299 away
  w.join('edge', 'edge', { x: 800, y: 500 }); // exactly 300 away: visible
  w.join('far', 'far', { x: 801, y: 500 }); // 301 away
  w.join('diag', 'diag', { x: 700, y: 700 }); // 282.8 away
  w.join('diagfar', 'diagfar', { x: 715, y: 715 }); // 304 away: distance is Euclidean, not per axis
  assert.deepEqual(w.snapshot('me').players.map((p) => p.id), ['close', 'edge', 'diag']);
  assert.deepEqual(w.snapshot('far').players.map((p) => p.id), ['close', 'edge', 'diag', 'diagfar']);
});

test('bullets outside the view radius are hidden; the viewer is never in players', () => {
  const w = world();
  w.join('a', 'a', { x: 100, y: 500 });
  w.join('b', 'b', { x: 100, y: 100 });
  w.input('a', { seq: 1, shoot: { x: 1, y: 0 } });
  w.tick();
  assert.equal(w.snapshot('a').bullets.length, 1);
  assert.equal(w.snapshot('b').bullets.length, 0, 'b is 400 units away from the bullet');
  assert.ok(!w.snapshot('a').players.some((p) => p.id === 'a'));
});

test('far players are completely absent, not just hidden', () => {
  const w = world();
  w.join('a', 'a', { x: 100, y: 100 });
  w.join('b', 'b', { x: 900, y: 900 });
  const json = JSON.stringify(w.snapshot('a'));
  assert.doesNotMatch(json, /"id":"b"/);
  assert.match(json, /"name":"b"/, 'only the leaderboard (public information) mentions b');
  assert.deepEqual(w.snapshot('a').players, []);
});

// ------------------------------------------------------------------ world: determinism

function scripted(seed) {
  const w = world({ seed });
  const script = createRng(999);
  for (let i = 0; i < 5; i++) w.join(`p${i}`, `p${i}`);
  const seqs = {};
  for (let t = 0; t < 300; t++) {
    for (let i = 0; i < 5; i++) {
      if (script.next() < 0.4) continue;
      const id = `p${i}`;
      seqs[id] = (seqs[id] ?? 0) + 1;
      w.input(id, { seq: seqs[id], dx: script.next() * 2 - 1, dy: script.next() * 2 - 1, ...(script.next() < 0.3 ? { shoot: { x: script.next() - 0.5, y: script.next() - 0.5 } } : {}) });
    }
    w.tick();
  }
  return w;
}

test('determinism: the same seed and inputs always produce the same world', () => {
  assert.deepEqual(scripted(42).state(), scripted(42).state());
  assert.notDeepEqual(scripted(42).state(), scripted(43).state());
});

test('the simulation actually does something over 300 ticks', () => {
  const state = scripted(42).state();
  assert.equal(state.tick, 300);
  assert.ok(state.players.some((p) => p.score > 0 || p.hp < 100), 'someone should have been hit');
});

test('players that leave stop being simulated; their bullets keep flying', () => {
  const w = world();
  w.join('a', 'a', { x: 100, y: 500 });
  w.join('b', 'b', { x: 100, y: 450 });
  w.input('a', { seq: 1, shoot: { x: 1, y: 0 } });
  w.tick();
  w.leave('a');
  w.tick();
  assert.equal(w.snapshot('b').bullets.length, 1);
  assert.throws(() => w.snapshot('a'));
});

// ------------------------------------------------------------------ TCP server

const closers = [];
after(() => { for (const c of closers) c(); });

async function startServer(options) {
  const server = createGameServer({ tickMs: 50, seed: 1, ...options });
  const port = await server.listen(0);
  closers.push(() => server.close());
  return { server, port };
}

function connect(port) {
  const socket = net.connect(port, '127.0.0.1');
  closers.push(() => socket.destroy());
  const client = { socket, messages: [], closed: false, buffer: '' };
  socket.setEncoding('utf8');
  socket.on('data', (d) => {
    client.buffer += d;
    let nl;
    while ((nl = client.buffer.indexOf('\n')) !== -1) {
      const line = client.buffer.slice(0, nl);
      client.buffer = client.buffer.slice(nl + 1);
      client.messages.push(JSON.parse(line));
    }
  });
  socket.on('close', () => { client.closed = true; });
  socket.on('error', () => {});
  client.send = (obj) => socket.write(`${JSON.stringify(obj)}\n`);
  client.until = async (pred, ms = 1500) => { for (let i = 0; i < ms / 10; i++) { const hit = client.messages.find(pred); if (hit) return hit; await sleep(10); } throw new Error(`timeout; got ${JSON.stringify(client.messages)}`); };
  client.last = (type) => client.messages.filter((m) => m.type === type).at(-1);
  return client;
}

async function joined(port, name) {
  const c = connect(port);
  c.send({ type: 'join', name });
  const welcome = await c.until((m) => m.type === 'welcome');
  return Object.assign(c, { id: welcome.id, welcome });
}

test('server: join gets a welcome with sequential ids and the world parameters', async () => {
  const { port } = await startServer({ width: 800, height: 600 });
  const a = await joined(port, 'ann');
  const b = await joined(port, 'bob');
  assert.deepEqual(a.welcome, { type: 'welcome', id: 'p1', tickMs: 50, width: 800, height: 600 });
  assert.equal(b.id, 'p2');
});

test('server: snapshots go out on every tick, including ackSeq and your position', async () => {
  const { server, port } = await startServer();
  const a = await joined(port, 'ann');
  const start = server.world.snapshot(a.id).you;
  a.send({ type: 'input', seq: 1, dx: 1, dy: 0 });
  await sleep(50);
  server.tick();
  const snap = await a.until((m) => m.type === 'snapshot');
  assert.equal(snap.tick, 1);
  assert.equal(snap.you.ackSeq, 1);
  assert.equal(snap.you.x, Math.min(1000, start.x + 10));
  server.tick();
  await a.until((m) => m.type === 'snapshot' && m.tick === 2);
});

test('server: two players see each other only when close; leaving removes a player', async () => {
  const { server, port } = await startServer();
  const a = await joined(port, 'ann');
  const b = await joined(port, 'bob');
  server.world.leave(a.id);
  server.world.leave(b.id);
  server.world.join(a.id, 'ann', { x: 100, y: 100 });
  server.world.join(b.id, 'bob', { x: 200, y: 100 });
  server.tick();
  const seenByA = await a.until((m) => m.type === 'snapshot');
  assert.deepEqual(seenByA.players.map((p) => p.name), ['bob']);
  server.world.leave(b.id);
  server.world.join(b.id, 'bob', { x: 900, y: 900 });
  server.tick();
  const later = await a.until((m) => m.type === 'snapshot' && m.tick === 2);
  assert.deepEqual(later.players, []);
});

test('server: a disconnect removes the player from the world', async () => {
  const { server, port } = await startServer();
  const a = await joined(port, 'ann');
  a.socket.destroy();
  await sleep(100);
  assert.throws(() => server.world.snapshot(a.id));
  server.tick();
});

test('server: shooting over the wire hits the other player', async () => {
  const { server, port } = await startServer();
  const a = await joined(port, 'ann');
  const b = await joined(port, 'bob');
  for (const [c, x] of [[a, 100], [b, 160]]) { server.world.leave(c.id); server.world.join(c.id, c === a ? 'ann' : 'bob', { x, y: 500 }); }
  a.send({ type: 'input', seq: 1, shoot: { x: 1, y: 0 } });
  await sleep(50);
  server.tick();
  server.tick();
  const snap = await b.until((m) => m.type === 'snapshot' && m.tick === 2);
  assert.equal(snap.you.hp, 75);
});

test('server: protocol errors are reported and the connection stays usable', async () => {
  const { server, port } = await startServer();
  const c = connect(port);
  c.socket.write('this is not json\n');
  await c.until((m) => m.type === 'error' && /JSON/i.test(m.message));
  c.send({ type: 'input', seq: 1, dx: 1, dy: 0 });
  await c.until((m) => m.type === 'error' && /join/.test(m.message));
  c.send({ type: 'dance' });
  await c.until((m) => m.type === 'error' && /unknown/.test(m.message));
  c.send({ type: 'join', name: 'bad name!' });
  await c.until((m) => m.type === 'error' && /name/.test(m.message));
  c.send({ type: 'join', name: 'x'.repeat(17) });
  c.send(null);
  c.send({ type: 'join', name: 'ok_name-1' });
  await c.until((m) => m.type === 'welcome');
  c.send({ type: 'join', name: 'again' });
  await c.until((m) => m.type === 'error' && /already/.test(m.message));
  c.send({ type: 'input', seq: 1, dx: 'fast', dy: 0 });
  await c.until((m) => m.type === 'error' && /rejected/.test(m.message));
  c.send({ type: 'input', seq: 1, dx: 1, dy: 0 });
  await sleep(50);
  server.tick();
  const snap = await c.until((m) => m.type === 'snapshot');
  assert.equal(snap.you.ackSeq, 1);
});

test('server: lines split across chunks and several lines per chunk', async () => {
  const { server, port } = await startServer();
  const c = connect(port);
  const join = `${JSON.stringify({ type: 'join', name: 'ann' })}\n`;
  c.socket.write(join.slice(0, 7));
  await sleep(20);
  c.socket.write(join.slice(7));
  await c.until((m) => m.type === 'welcome');
  const inputs = [1, 2, 3].map((seq) => `${JSON.stringify({ type: 'input', seq, dx: 0, dy: 0 })}\n`).join('');
  c.socket.write(inputs);
  await sleep(50);
  server.tick();
  assert.equal((await c.until((m) => m.type === 'snapshot')).you.ackSeq, 3);
});

test('server: an oversized line closes the connection', async () => {
  const { port } = await startServer();
  const c = connect(port);
  c.socket.write(`${'x'.repeat(10_000)}`);
  for (let i = 0; i < 100 && !c.closed; i++) await sleep(10);
  assert.equal(c.closed, true);
});

test('server: unjoined connections receive no snapshots', async () => {
  const { server, port } = await startServer();
  const lurker = connect(port);
  const a = await joined(port, 'ann');
  server.tick();
  await a.until((m) => m.type === 'snapshot');
  await sleep(50);
  assert.equal(lurker.messages.length, 0);
});

test('server: start() ticks on a timer and stop() halts it', async () => {
  const { server, port } = await startServer({ tickMs: 20 });
  const a = await joined(port, 'ann');
  server.start();
  await a.until((m) => m.type === 'snapshot' && m.tick >= 3);
  server.stop();
  await sleep(60);
  const count = a.messages.length;
  await sleep(100);
  assert.equal(a.messages.length, count);
});
