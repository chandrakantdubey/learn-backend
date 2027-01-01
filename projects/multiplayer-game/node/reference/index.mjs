import net from 'node:net';

export const CONFIG = {
  PLAYER_SPEED: 200, PLAYER_RADIUS: 15, BULLET_SPEED: 500, BULLET_TTL_TICKS: 40,
  BULLET_DAMAGE: 25, MAX_HP: 100, SHOT_COOLDOWN_TICKS: 5, RESPAWN_TICKS: 40, VIEW_RADIUS: 300,
};

export function createRng(seed) {
  let a = seed | 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (n) => Math.floor(next() * n) };
}

const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function createWorld({ width = 1000, height = 1000, seed = 1, tickMs = 50 } = {}) {
  const rng = createRng(seed);
  const players = new Map();
  let bullets = [];
  let tickNumber = 0;
  let nextBulletId = 1;
  const step = tickMs / 1000;
  const speedPerTick = CONFIG.PLAYER_SPEED * step;
  const bulletPerTick = CONFIG.BULLET_SPEED * step;

  const randomSpawn = () => ({ x: 50 + rng.int(width - 100), y: 50 + rng.int(height - 100) });
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function closestApproach(a, b, c) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : clamp(((c.x - a.x) * dx + (c.y - a.y) * dy) / len2, 0, 1);
    return { t, d: Math.hypot(a.x + dx * t - c.x, a.y + dy * t - c.y) };
  }

  const publicPlayer = (p) => ({ id: p.id, name: p.name, x: p.x, y: p.y, hp: p.hp, alive: p.alive });

  return {
    join(id, name, spawn = {}) {
      if (players.has(id)) throw new Error(`player ${id} already joined`);
      const at = spawn.x !== undefined && spawn.y !== undefined ? spawn : randomSpawn();
      players.set(id, {
        id, name, x: at.x, y: at.y, hp: CONFIG.MAX_HP, score: 0, alive: true, ackSeq: 0,
        move: { dx: 0, dy: 0 }, shot: null, lastShotTick: -Infinity, respawnTick: 0,
      });
    },

    leave(id) {
      players.delete(id);
    },

    input(id, message) {
      const p = players.get(id);
      if (!p) return { accepted: false, reason: 'unknown player' };
      const { seq, shoot } = message ?? {};
      const dx = message?.dx ?? 0;
      const dy = message?.dy ?? 0;
      if (!Number.isInteger(seq) || seq <= p.ackSeq) return { accepted: false, reason: 'stale or invalid seq' };
      if (!isFiniteNumber(dx) || !isFiniteNumber(dy)) return { accepted: false, reason: 'invalid movement vector' };
      let aim = null;
      if (shoot !== undefined && shoot !== null) {
        if (typeof shoot !== 'object' || !isFiniteNumber(shoot.x) || !isFiniteNumber(shoot.y) || (shoot.x === 0 && shoot.y === 0)) {
          return { accepted: false, reason: 'invalid aim vector' };
        }
        const len = Math.hypot(shoot.x, shoot.y);
        aim = { x: shoot.x / len, y: shoot.y / len };
      }
      const len = Math.hypot(dx, dy);
      p.move = len > 1 ? { dx: dx / len, dy: dy / len } : { dx, dy };
      if (aim) p.shot = aim;
      p.ackSeq = seq;
      return { accepted: true };
    },

    tick() {
      tickNumber++;
      for (const p of players.values()) {
        if (!p.alive && tickNumber >= p.respawnTick) {
          Object.assign(p, randomSpawn(), { hp: CONFIG.MAX_HP, alive: true });
        }
      }
      for (const p of players.values()) {
        if (!p.alive) continue;
        p.x = clamp(p.x + p.move.dx * speedPerTick, 0, width);
        p.y = clamp(p.y + p.move.dy * speedPerTick, 0, height);
      }
      for (const p of players.values()) {
        const aim = p.shot;
        p.shot = null;
        if (!p.alive || !aim || tickNumber - p.lastShotTick < CONFIG.SHOT_COOLDOWN_TICKS) continue;
        p.lastShotTick = tickNumber;
        bullets.push({ id: nextBulletId++, owner: p.id, x: p.x, y: p.y, vx: aim.x * bulletPerTick, vy: aim.y * bulletPerTick, age: 0 });
      }
      const survivors = [];
      for (const b of bullets) {
        const from = { x: b.x, y: b.y };
        b.x += b.vx;
        b.y += b.vy;
        b.age++;
        let target = null;
        let targetT = Infinity;
        for (const p of players.values()) {
          if (!p.alive || p.id === b.owner) continue;
          const { t, d } = closestApproach(from, b, p);
          if (d <= CONFIG.PLAYER_RADIUS && t < targetT) { target = p; targetT = t; }
        }
        if (target) {
          target.hp -= CONFIG.BULLET_DAMAGE;
          if (target.hp <= 0) {
            target.hp = 0;
            target.alive = false;
            target.respawnTick = tickNumber + CONFIG.RESPAWN_TICKS;
            target.move = { dx: 0, dy: 0 };
            const owner = players.get(b.owner);
            if (owner) owner.score++;
          }
          continue;
        }
        if (b.x < 0 || b.x > width || b.y < 0 || b.y > height || b.age >= CONFIG.BULLET_TTL_TICKS) continue;
        survivors.push(b);
      }
      bullets = survivors;
      return tickNumber;
    },

    snapshot(id) {
      const me = players.get(id);
      if (!me) throw new Error(`unknown player ${id}`);
      const near = (o) => dist(me, o) <= CONFIG.VIEW_RADIUS;
      return {
        tick: tickNumber,
        you: { id: me.id, name: me.name, x: me.x, y: me.y, hp: me.hp, score: me.score, alive: me.alive, ackSeq: me.ackSeq },
        players: [...players.values()].filter((p) => p.id !== id && near(p)).map(publicPlayer),
        bullets: bullets.filter(near).map((b) => ({ id: b.id, owner: b.owner, x: b.x, y: b.y })),
        leaderboard: [...players.values()].map((p) => ({ name: p.name, score: p.score })).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)).slice(0, 5),
      };
    },

    state() {
      return JSON.parse(JSON.stringify({
        tick: tickNumber,
        players: [...players.values()].map((p) => ({ ...p, lastShotTick: Number.isFinite(p.lastShotTick) ? p.lastShotTick : null })),
        bullets,
      }));
    },
  };
}

export function createGameServer({ tickMs = 50, seed = 1, width = 1000, height = 1000 } = {}) {
  const world = createWorld({ width, height, seed, tickMs });
  const clients = new Set();
  let nextId = 1;
  let timer = null;
  let server = null;

  const send = (client, obj) => { if (!client.socket.destroyed) client.socket.write(`${JSON.stringify(obj)}\n`); };

  function handle(client, line) {
    let msg;
    try { msg = JSON.parse(line); } catch { return send(client, { type: 'error', message: 'invalid JSON' }); }
    if (msg === null || typeof msg !== 'object') return send(client, { type: 'error', message: 'expected a JSON object' });
    if (msg.type === 'join') {
      if (client.player) return send(client, { type: 'error', message: 'already joined' });
      if (typeof msg.name !== 'string' || !/^[A-Za-z0-9_-]{1,16}$/.test(msg.name)) return send(client, { type: 'error', message: 'name must be 1-16 characters: letters, digits, _ or -' });
      client.player = client.id;
      world.join(client.id, msg.name);
      return send(client, { type: 'welcome', id: client.id, tickMs, width, height });
    }
    if (msg.type === 'input') {
      if (!client.player) return send(client, { type: 'error', message: 'join first' });
      const result = world.input(client.player, msg);
      if (!result.accepted) send(client, { type: 'error', message: `input rejected: ${result.reason}` });
      return undefined;
    }
    return send(client, { type: 'error', message: 'unknown message type' });
  }

  function tick() {
    world.tick();
    for (const client of clients) if (client.player) send(client, { type: 'snapshot', ...world.snapshot(client.player) });
  }

  return {
    world,
    tick,
    start() { if (!timer) timer = setInterval(tick, tickMs); },
    stop() { clearInterval(timer); timer = null; },
    listen(port = 0) {
      server = net.createServer((socket) => {
        const client = { socket, id: `p${nextId++}`, player: null };
        clients.add(client);
        let buffer = '';
        socket.setEncoding('utf8');
        socket.on('data', (chunk) => {
          buffer += chunk;
          let nl;
          while ((nl = buffer.indexOf('\n')) !== -1) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            if (line) handle(client, line);
          }
          if (Buffer.byteLength(buffer) > 4096) socket.destroy();
        });
        const gone = () => {
          if (!clients.delete(client)) return;
          if (client.player) world.leave(client.player);
        };
        socket.on('close', gone);
        socket.on('error', () => socket.destroy());
      });
      return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server.address().port)));
    },
    close() {
      this.stop();
      for (const c of clients) c.socket.destroy();
      server?.close();
    },
  };
}
