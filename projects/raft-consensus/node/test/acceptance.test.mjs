import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadProject } from '../../../../tools/project.mjs';
const { createNode } = await loadProject(import.meta.url);

// ---------------------------------------------------------------- simulated cluster
// No real timers or sockets: time advances only through step(), messages are delivered in
// order with zero latency unless a link is blocked. Everything is deterministic.

function lcg(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function makeCluster(size, seed = 1) {
  const ids = Array.from({ length: size }, (_, i) => `n${i + 1}`);
  const nodes = new Map();
  const storages = new Map();
  const applied = new Map();
  const blocked = new Set();
  const down = new Set();
  const queue = [];
  const leadersByTerm = new Map();

  function start(id) {
    if (!storages.has(id)) {
      storages.set(id, {
        data: undefined,
        load() { return this.data === undefined ? undefined : structuredClone(this.data); },
        save(s) { this.data = structuredClone(s); },
      });
    }
    applied.set(id, []);
    const node = createNode({
      id,
      peers: ids.filter((p) => p !== id),
      storage: storages.get(id),
      random: lcg(seed * 100 + Number(id.slice(1))),
      apply: (command) => applied.get(id).push(command),
      send(to, msg) {
        const me = nodes.get(id);
        // Durability invariant: persistent state is saved before any message leaves.
        if (me) {
          const saved = storages.get(id).data;
          assert.ok(saved, `${id} sent a message before saving state`);
          assert.equal(saved.currentTerm, me.term, `${id} must persist its term before sending`);
          assert.equal(saved.votedFor, me.votedFor, `${id} must persist its vote before sending`);
          assert.equal(saved.log.length, me.log.length, `${id} must persist its log before sending`);
        }
        if (blocked.has(`${id}>${to}`)) return;
        queue.push({ from: id, to, msg: structuredClone(msg) });
      },
    });
    nodes.set(id, node);
  }
  ids.forEach(start);

  function drain() {
    let guard = 0;
    while (queue.length) {
      assert.ok(++guard < 100000, 'message storm: the cluster never settles');
      const { from, to, msg } = queue.shift();
      if (down.has(to) || blocked.has(`${from}>${to}`)) continue;
      nodes.get(to).receive(from, msg);
    }
  }

  const cluster = {
    ids, nodes, applied, storages,
    node: (id) => nodes.get(id),
    up: () => ids.filter((i) => !down.has(i)),
    step(ms = 10) {
      for (const id of ids) {
        if (down.has(id)) continue;
        nodes.get(id).tick(ms);
        drain();
      }
      for (const id of ids) {
        if (down.has(id)) continue;
        const n = nodes.get(id);
        if (n.state === 'leader') {
          if (!leadersByTerm.has(n.term)) leadersByTerm.set(n.term, new Set());
          leadersByTerm.get(n.term).add(id);
        }
      }
    },
    run(ms) { for (let t = 0; t < ms; t += 10) cluster.step(10); },
    until(cond, maxMs = 3000) {
      for (let t = 0; t < maxMs; t += 10) {
        if (cond()) return true;
        cluster.step(10);
      }
      return cond();
    },
    leaders: () => cluster.up().filter((i) => nodes.get(i).state === 'leader'),
    leader() {
      const l = cluster.leaders();
      return l.length === 1 ? nodes.get(l[0]) : undefined;
    },
    isolate(id) {
      for (const o of ids) if (o !== id) { blocked.add(`${id}>${o}`); blocked.add(`${o}>${id}`); }
    },
    partition(groupA) {
      for (const a of ids) for (const b of ids) {
        if (a !== b && groupA.includes(a) !== groupA.includes(b)) blocked.add(`${a}>${b}`);
      }
    },
    heal() { blocked.clear(); },
    crash(id) { down.add(id); },
    restart(id) { down.delete(id); start(id); },
    assertOneLeaderPerTerm() {
      for (const [term, set] of leadersByTerm) assert.ok(set.size <= 1, `term ${term} had leaders ${[...set]}`);
    },
  };
  return cluster;
}

const electLeader = (c) => {
  assert.ok(c.until(() => c.leader() !== undefined), 'no leader was elected');
  return c.leader();
};

// ---------------------------------------------------------------- election

test('a new node is a follower in term 0 with an empty log', () => {
  const c = makeCluster(3);
  const n = c.node('n1');
  assert.equal(n.state, 'follower');
  assert.equal(n.term, 0);
  assert.equal(n.votedFor, null);
  assert.deepEqual(n.log, []);
  assert.equal(n.commitIndex, 0);
});

test('a three node cluster elects exactly one leader and the others follow it', () => {
  const c = makeCluster(3);
  const leader = electLeader(c);
  c.run(500);
  assert.equal(c.leaders().length, 1);
  assert.ok(leader.term >= 1);
  for (const id of c.ids) {
    const n = c.node(id);
    assert.equal(n.term, leader.term, `${id} term`);
    assert.equal(n.leaderId, leader.id, `${id} leaderId`);
    if (n !== leader) assert.equal(n.state, 'follower');
  }
  c.assertOneLeaderPerTerm();
});

test('a single node cluster elects itself and commits on its own', () => {
  const c = makeCluster(1);
  const leader = electLeader(c);
  const r = leader.propose('solo');
  assert.equal(r.ok, true);
  assert.equal(leader.commitIndex, 1);
  assert.deepEqual(c.applied.get('n1'), ['solo']);
});

test('election works for many seeds and cluster sizes, with one leader per term', () => {
  for (const size of [3, 5]) {
    for (let seed = 1; seed <= 12; seed++) {
      const c = makeCluster(size, seed);
      electLeader(c);
      c.run(300);
      c.assertOneLeaderPerTerm();
    }
  }
});

test('a leader that loses contact is replaced, and it steps down when it returns', () => {
  const c = makeCluster(3);
  const old = electLeader(c);
  c.isolate(old.id);
  assert.ok(c.until(() => c.up().some((i) => i !== old.id && c.node(i).state === 'leader')), 'no failover');
  const fresh = c.up().map((i) => c.node(i)).find((n) => n.id !== old.id && n.state === 'leader');
  assert.ok(fresh.term > old.term);
  c.heal();
  assert.ok(c.until(() => c.leaders().length === 1), 'old leader did not step down');
  assert.equal(c.leader().id, fresh.id);
  assert.equal(c.node(old.id).state, 'follower');
  assert.equal(c.node(old.id).term, fresh.term);
  c.assertOneLeaderPerTerm();
});

test('an isolated node keeps raising its term but cannot become leader', () => {
  const c = makeCluster(3);
  electLeader(c);
  const loner = c.ids.find((i) => c.node(i).state !== 'leader');
  c.isolate(loner);
  c.run(2000);
  assert.notEqual(c.node(loner).state, 'leader');
  assert.ok(c.node(loner).term > 1);
});

test('without a majority there is no leader', () => {
  const c = makeCluster(5);
  c.partition(['n1', 'n2']);
  c.run(3000);
  const l = c.leaders();
  assert.ok(l.every((id) => ['n3', 'n4', 'n5'].includes(id)), `minority leader ${l}`);
});

// ---------------------------------------------------------------- replication

test('proposals on a follower are refused and name the leader', () => {
  const c = makeCluster(3);
  const leader = electLeader(c);
  c.run(200);
  const follower = c.ids.map((i) => c.node(i)).find((n) => n !== leader);
  assert.deepEqual(follower.propose('x'), { ok: false, leaderId: leader.id });
  assert.equal(follower.log.length, 0);
});

test('a committed entry reaches every node, in order, exactly once', () => {
  const c = makeCluster(3);
  const leader = electLeader(c);
  const results = ['a', 'b', { n: 3 }].map((cmd) => leader.propose(cmd));
  assert.deepEqual(results.map((r) => r.index), [1, 2, 3]);
  assert.ok(results.every((r) => r.ok && r.term === leader.term));
  assert.ok(c.until(() => c.ids.every((i) => c.applied.get(i).length === 3)), 'entries not applied everywhere');
  for (const id of c.ids) assert.deepEqual(c.applied.get(id), ['a', 'b', { n: 3 }]);
  c.run(300);
  for (const id of c.ids) assert.equal(c.applied.get(id).length, 3);
  assert.equal(leader.commitIndex, 3);
  assert.deepEqual(leader.log.map((e) => e.command), ['a', 'b', { n: 3 }]);
});

test('the leader waits for a majority before committing', () => {
  const c = makeCluster(5);
  const leader = electLeader(c);
  c.run(200);
  const others = c.ids.filter((i) => i !== leader.id);
  c.partition([leader.id, others[0]]); // leader plus one: only 2 of 5
  const r = leader.propose('not yet');
  assert.equal(r.ok, true);
  c.run(1000);
  assert.equal(leader.commitIndex, 0);
  assert.deepEqual(c.applied.get(leader.id), []);
});

test('commits succeed with a minority of nodes down', () => {
  const c = makeCluster(5);
  const leader = electLeader(c);
  const others = c.ids.filter((i) => i !== leader.id);
  c.crash(others[0]);
  c.crash(others[1]);
  leader.propose('still works');
  assert.ok(c.until(() => leader.commitIndex === 1));
  assert.deepEqual(c.applied.get(leader.id), ['still works']);
});

test('a follower that missed entries catches up after it reconnects', () => {
  const c = makeCluster(3);
  const leader = electLeader(c);
  const lagger = c.ids.find((i) => i !== leader.id);
  c.isolate(lagger);
  for (let i = 0; i < 5; i++) leader.propose(`e${i}`);
  c.run(300);
  assert.equal(c.node(lagger).log.length, 0);
  c.heal();
  assert.ok(c.until(() => c.applied.get(lagger).length === 5), 'follower did not catch up');
  assert.deepEqual(c.applied.get(lagger), ['e0', 'e1', 'e2', 'e3', 'e4']);
  assert.equal(c.leaders().length, 1);
});

// ---------------------------------------------------------------- safety

test('an entry that was only on a deposed minority leader is discarded, and committed entries survive', () => {
  const c = makeCluster(5);
  const old = electLeader(c);
  old.propose('committed-1');
  assert.ok(c.until(() => c.ids.every((i) => c.applied.get(i).length === 1)));

  const buddy = c.ids.find((i) => i !== old.id);
  const majority = c.ids.filter((i) => i !== old.id && i !== buddy);
  c.partition([old.id, buddy]);
  assert.equal(old.propose('lost').ok, true);
  c.run(500);
  assert.equal(old.commitIndex, 1, 'minority leader must not commit');

  assert.ok(c.until(() => majority.some((i) => c.node(i).state === 'leader')), 'majority side elected no leader');
  const fresh = majority.map((i) => c.node(i)).find((n) => n.state === 'leader');
  fresh.propose('committed-2');
  assert.ok(c.until(() => majority.every((i) => c.applied.get(i).length === 2)));

  c.heal();
  assert.ok(c.until(() => c.ids.every((i) => c.applied.get(i).length === 2)), 'cluster did not converge');
  for (const id of c.ids) {
    assert.deepEqual(c.applied.get(id), ['committed-1', 'committed-2'], id);
    assert.deepEqual(c.node(id).log.map((e) => e.command), ['committed-1', 'committed-2'], `${id} log`);
  }
  assert.equal(c.leaders().length, 1);
  c.assertOneLeaderPerTerm();
});

test('a node with a stale log cannot win an election', () => {
  const c = makeCluster(3);
  const leader = electLeader(c);
  const stale = c.ids.find((i) => i !== leader.id);
  c.isolate(stale);
  leader.propose('x');
  leader.propose('y');
  c.run(300);
  c.run(1000); // stale keeps campaigning with a higher term
  c.heal();
  assert.ok(c.until(() => c.leaders().length === 1 && c.ids.every((i) => c.applied.get(i).length === 2)), 'no convergence');
  assert.deepEqual(c.node(c.leader().id).log.map((e) => e.command), ['x', 'y']);
  assert.deepEqual(c.applied.get(stale), ['x', 'y']);
  c.assertOneLeaderPerTerm();
});

test('a node votes for at most one candidate per term', () => {
  const sent = [];
  // Drive one node directly: two candidates ask for the same term.
  const solo = createNode({
    id: 'v', peers: ['x', 'y'], storage: { load: () => undefined, save() {} },
    send: (to, m) => sent.push({ to, m }),
  });
  const ask = (candidate) => ({ type: 'requestVote', term: 5, candidateId: candidate, lastLogIndex: 0, lastLogTerm: 0 });
  solo.receive('x', ask('x'));
  solo.receive('y', ask('y'));
  const grants = sent.filter((s) => s.m.granted === true);
  assert.equal(grants.length, 1);
  assert.equal(grants[0].to, 'x');
  assert.equal(solo.votedFor, 'x');
  assert.equal(solo.term, 5);
});

// ---------------------------------------------------------------- persistence

test('persistent state is written in the documented shape', () => {
  const c = makeCluster(3);
  const leader = electLeader(c);
  leader.propose('keep');
  c.run(200);
  const saved = c.storages.get(leader.id).data;
  assert.equal(saved.currentTerm, leader.term);
  assert.equal(saved.votedFor, leader.id);
  assert.deepEqual(saved.log, [{ term: leader.term, command: 'keep' }]);
});

test('a restarted node keeps its term, vote and log, and rejoins without disruption', () => {
  const c = makeCluster(3);
  const leader = electLeader(c);
  leader.propose('one');
  assert.ok(c.until(() => c.ids.every((i) => c.applied.get(i).length === 1)));
  const follower = c.ids.find((i) => i !== leader.id);
  const before = { term: c.node(follower).term, votedFor: c.node(follower).votedFor };
  c.crash(follower);
  leader.propose('two');
  c.run(200);
  c.restart(follower);
  const reborn = c.node(follower);
  assert.equal(reborn.state, 'follower');
  assert.equal(reborn.term, before.term);
  assert.equal(reborn.votedFor, before.votedFor);
  assert.deepEqual(reborn.log.map((e) => e.command), ['one']);
  assert.ok(c.until(() => c.applied.get(follower).length === 2), 'restarted node did not catch up');
  assert.equal(c.leader().id, leader.id);
  assert.equal(c.leader().term, leader.term, 'a returning node must not force a new election');
});

test('the whole cluster can crash and restart without losing committed entries', () => {
  const c = makeCluster(3);
  const leader = electLeader(c);
  leader.propose('durable');
  assert.ok(c.until(() => c.ids.every((i) => c.applied.get(i).length === 1)));
  for (const id of c.ids) c.crash(id);
  for (const id of c.ids) c.restart(id);
  const again = electLeader(c);
  assert.ok(again.term > leader.term);
  again.propose('after');
  assert.ok(c.until(() => c.ids.every((i) => c.applied.get(i).join() === 'durable,after')), 'state lost across restart');
  c.assertOneLeaderPerTerm();
});
