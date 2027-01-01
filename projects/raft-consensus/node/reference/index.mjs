// Raft consensus node: leader election, log replication, persistence.
// Time is driven by tick(ms) and messages by receive(from, message), so a test can run it deterministically.

export function createNode({
  id,
  peers,
  send,
  storage,
  random = Math.random,
  electionTimeoutMs = [150, 300],
  heartbeatMs = 50,
  apply = () => {},
}) {
  const saved = storage.load() ?? {};
  let currentTerm = saved.currentTerm ?? 0;
  let votedFor = saved.votedFor ?? null;
  let log = saved.log ? structuredClone(saved.log) : []; // entry i lives at index i + 1

  let state = 'follower';
  let leaderId = null;
  let commitIndex = 0;
  let lastApplied = 0;
  let votes = new Set();
  const nextIndex = new Map();
  const matchIndex = new Map();
  let electionElapsed = 0;
  let heartbeatElapsed = 0;
  let electionTimeout = pickTimeout();

  const majority = Math.floor((peers.length + 1) / 2) + 1;

  function pickTimeout() {
    const [lo, hi] = electionTimeoutMs;
    return lo + random() * (hi - lo);
  }

  function persist() {
    storage.save(structuredClone({ currentTerm, votedFor, log }));
  }

  function resetElectionTimer() {
    electionElapsed = 0;
    electionTimeout = pickTimeout();
  }

  const lastLogIndex = () => log.length;
  const lastLogTerm = () => (log.length ? log[log.length - 1].term : 0);

  function stepDown(term) {
    if (term > currentTerm) {
      currentTerm = term;
      votedFor = null;
      persist();
    }
    if (state !== 'follower') {
      state = 'follower';
      resetElectionTimer();
    }
  }

  function startElection() {
    state = 'candidate';
    currentTerm += 1;
    votedFor = id;
    leaderId = null;
    votes = new Set([id]);
    persist();
    resetElectionTimer();
    if (votes.size >= majority) return becomeLeader();
    for (const peer of peers) {
      send(peer, {
        type: 'requestVote',
        term: currentTerm,
        candidateId: id,
        lastLogIndex: lastLogIndex(),
        lastLogTerm: lastLogTerm(),
      });
    }
  }

  function becomeLeader() {
    state = 'leader';
    leaderId = id;
    heartbeatElapsed = 0;
    for (const peer of peers) {
      nextIndex.set(peer, log.length + 1);
      matchIndex.set(peer, 0);
    }
    for (const peer of peers) replicate(peer);
    advanceCommit();
  }

  function replicate(peer) {
    const prev = nextIndex.get(peer) - 1;
    send(peer, {
      type: 'appendEntries',
      term: currentTerm,
      leaderId: id,
      prevLogIndex: prev,
      prevLogTerm: prev > 0 ? log[prev - 1].term : 0,
      entries: structuredClone(log.slice(prev)),
      leaderCommit: commitIndex,
    });
  }

  function applyCommitted() {
    while (lastApplied < commitIndex) {
      lastApplied += 1;
      apply(structuredClone(log[lastApplied - 1].command), lastApplied);
    }
  }

  function advanceCommit() {
    for (let n = log.length; n > commitIndex; n--) {
      if (log[n - 1].term !== currentTerm) break; // only commit entries of the current term by counting
      let count = 1;
      for (const peer of peers) if (matchIndex.get(peer) >= n) count++;
      if (count >= majority) {
        commitIndex = n;
        applyCommitted();
        break;
      }
    }
  }

  function onRequestVote(from, m) {
    if (m.term > currentTerm) stepDown(m.term);
    let granted = false;
    if (m.term === currentTerm && (votedFor === null || votedFor === m.candidateId)) {
      const upToDate =
        m.lastLogTerm > lastLogTerm() || (m.lastLogTerm === lastLogTerm() && m.lastLogIndex >= lastLogIndex());
      if (upToDate) {
        granted = true;
        votedFor = m.candidateId;
        persist();
        resetElectionTimer();
      }
    }
    send(from, { type: 'voteReply', term: currentTerm, granted });
  }

  function onVoteReply(from, m) {
    if (m.term > currentTerm) return stepDown(m.term);
    if (state !== 'candidate' || m.term !== currentTerm || !m.granted) return;
    votes.add(from);
    if (votes.size >= majority) becomeLeader();
  }

  function onAppendEntries(from, m) {
    if (m.term < currentTerm) {
      send(from, { type: 'appendReply', term: currentTerm, success: false, matchIndex: 0 });
      return;
    }
    stepDown(m.term);
    leaderId = m.leaderId;
    resetElectionTimer();

    const prev = m.prevLogIndex;
    if (prev > log.length || (prev > 0 && log[prev - 1].term !== m.prevLogTerm)) {
      send(from, { type: 'appendReply', term: currentTerm, success: false, matchIndex: 0 });
      return;
    }
    let changed = false;
    m.entries.forEach((entry, i) => {
      const index = prev + 1 + i;
      if (index <= log.length && log[index - 1].term !== entry.term) {
        log = log.slice(0, index - 1);
        changed = true;
      }
      if (index > log.length) {
        log.push(structuredClone(entry));
        changed = true;
      }
    });
    if (changed) persist();
    const match = prev + m.entries.length;
    if (m.leaderCommit > commitIndex) {
      commitIndex = Math.min(m.leaderCommit, match);
      applyCommitted();
    }
    send(from, { type: 'appendReply', term: currentTerm, success: true, matchIndex: match });
  }

  function onAppendReply(from, m) {
    if (m.term > currentTerm) return stepDown(m.term);
    if (state !== 'leader' || m.term !== currentTerm) return;
    if (m.success) {
      matchIndex.set(from, Math.max(matchIndex.get(from), m.matchIndex));
      nextIndex.set(from, matchIndex.get(from) + 1);
      advanceCommit();
    } else {
      nextIndex.set(from, Math.max(1, nextIndex.get(from) - 1));
      replicate(from);
    }
  }

  return {
    tick(ms) {
      if (state === 'leader') {
        heartbeatElapsed += ms;
        if (heartbeatElapsed >= heartbeatMs) {
          heartbeatElapsed = 0;
          for (const peer of peers) replicate(peer);
        }
      } else {
        electionElapsed += ms;
        if (electionElapsed >= electionTimeout) startElection();
      }
    },
    receive(from, message) {
      if (message.type === 'requestVote') onRequestVote(from, message);
      else if (message.type === 'voteReply') onVoteReply(from, message);
      else if (message.type === 'appendEntries') onAppendEntries(from, message);
      else if (message.type === 'appendReply') onAppendReply(from, message);
    },
    propose(command) {
      if (state !== 'leader') return { ok: false, leaderId };
      log.push({ term: currentTerm, command: structuredClone(command) });
      persist();
      for (const peer of peers) replicate(peer);
      advanceCommit();
      return { ok: true, index: log.length, term: currentTerm };
    },
    get id() { return id; },
    get state() { return state; },
    get term() { return currentTerm; },
    get votedFor() { return votedFor; },
    get leaderId() { return leaderId; },
    get commitIndex() { return commitIndex; },
    get log() { return structuredClone(log); },
  };
}
