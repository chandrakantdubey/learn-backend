package raftconsensus

import (
	"fmt"
	"reflect"
	"sort"
	"testing"
	"time"
)

// ---------------------------------------------------------------- simulated cluster
// No real timers or sockets: time advances only through step, messages are delivered in
// order with zero latency unless a link is blocked. Everything is deterministic.

func lcg(seed uint64) func() float64 {
	s := seed
	return func() float64 {
		s = (s*1664525 + 1013904223) % 4294967296
		return float64(s) / 4294967296
	}
}

type memStorage struct {
	data  PersistentState
	saved bool
}

func (s *memStorage) Load() (PersistentState, bool) {
	if !s.saved {
		return PersistentState{}, false
	}
	return PersistentState{CurrentTerm: s.data.CurrentTerm, VotedFor: s.data.VotedFor, Log: append([]Entry(nil), s.data.Log...)}, true
}

func (s *memStorage) Save(st PersistentState) {
	s.data = PersistentState{CurrentTerm: st.CurrentTerm, VotedFor: st.VotedFor, Log: append([]Entry(nil), st.Log...)}
	s.saved = true
}

type envelope struct {
	from, to string
	msg      Message
}

type cluster struct {
	t       *testing.T
	seed    uint64
	ids     []string
	nodes   map[string]*Node
	storage map[string]*memStorage
	applied map[string][]any
	blocked map[string]bool
	down    map[string]bool
	queue   []envelope
	leaders map[int]map[string]bool
}

func newCluster(t *testing.T, size int, seed uint64) *cluster {
	c := &cluster{
		t: t, seed: seed,
		nodes:   map[string]*Node{},
		storage: map[string]*memStorage{},
		applied: map[string][]any{},
		blocked: map[string]bool{},
		down:    map[string]bool{},
		leaders: map[int]map[string]bool{},
	}
	for i := 0; i < size; i++ {
		c.ids = append(c.ids, fmt.Sprintf("n%d", i+1))
	}
	for _, id := range c.ids {
		c.start(id)
	}
	return c
}

func (c *cluster) start(id string) {
	if c.storage[id] == nil {
		c.storage[id] = &memStorage{}
	}
	c.applied[id] = nil
	var peers []string
	for _, p := range c.ids {
		if p != id {
			peers = append(peers, p)
		}
	}
	var num int
	fmt.Sscanf(id, "n%d", &num)
	c.nodes[id] = NewNode(Config{
		ID:      id,
		Peers:   peers,
		Storage: c.storage[id],
		Random:  lcg(c.seed*100 + uint64(num)),
		Apply:   func(command any, index int) { c.applied[id] = append(c.applied[id], command) },
		Send: func(to string, msg Message) {
			me := c.nodes[id]
			// Durability invariant: persistent state is saved before any message leaves.
			if me != nil {
				st := c.storage[id]
				if !st.saved {
					c.t.Fatalf("%s sent a message before saving state", id)
				}
				if st.data.CurrentTerm != me.Term() {
					c.t.Fatalf("%s must persist its term before sending", id)
				}
				if st.data.VotedFor != me.VotedFor() {
					c.t.Fatalf("%s must persist its vote before sending", id)
				}
				if len(st.data.Log) != len(me.Log()) {
					c.t.Fatalf("%s must persist its log before sending", id)
				}
			}
			if c.blocked[id+">"+to] {
				return
			}
			c.queue = append(c.queue, envelope{id, to, cloneMessage(msg)})
		},
	})
}

func cloneMessage(m Message) Message {
	m.Entries = append([]Entry(nil), m.Entries...)
	return m
}

func (c *cluster) drain() {
	guard := 0
	for len(c.queue) > 0 {
		guard++
		if guard >= 100000 {
			c.t.Fatal("message storm: the cluster never settles")
		}
		e := c.queue[0]
		c.queue = c.queue[1:]
		if c.down[e.to] || c.blocked[e.from+">"+e.to] {
			continue
		}
		c.nodes[e.to].Receive(e.from, e.msg)
	}
}

func (c *cluster) up() []string {
	var out []string
	for _, id := range c.ids {
		if !c.down[id] {
			out = append(out, id)
		}
	}
	return out
}

func (c *cluster) step(d time.Duration) {
	for _, id := range c.ids {
		if c.down[id] {
			continue
		}
		c.nodes[id].Tick(d)
		c.drain()
	}
	for _, id := range c.ids {
		if c.down[id] {
			continue
		}
		n := c.nodes[id]
		if n.Role() == Leader {
			if c.leaders[n.Term()] == nil {
				c.leaders[n.Term()] = map[string]bool{}
			}
			c.leaders[n.Term()][id] = true
		}
	}
}

const tenMs = 10 * time.Millisecond

func (c *cluster) run(ms int) {
	for t := 0; t < ms; t += 10 {
		c.step(tenMs)
	}
}

func (c *cluster) until(cond func() bool) bool { return c.untilMax(cond, 3000) }

func (c *cluster) untilMax(cond func() bool, maxMs int) bool {
	for t := 0; t < maxMs; t += 10 {
		if cond() {
			return true
		}
		c.step(tenMs)
	}
	return cond()
}

func (c *cluster) leaderIDs() []string {
	var out []string
	for _, id := range c.up() {
		if c.nodes[id].Role() == Leader {
			out = append(out, id)
		}
	}
	return out
}

// leader returns the only leader, or nil.
func (c *cluster) leader() *Node {
	l := c.leaderIDs()
	if len(l) == 1 {
		return c.nodes[l[0]]
	}
	return nil
}

func (c *cluster) isolate(id string) {
	for _, o := range c.ids {
		if o != id {
			c.blocked[id+">"+o] = true
			c.blocked[o+">"+id] = true
		}
	}
}

func contains(list []string, s string) bool {
	for _, x := range list {
		if x == s {
			return true
		}
	}
	return false
}

func (c *cluster) partition(groupA ...string) {
	for _, a := range c.ids {
		for _, b := range c.ids {
			if a != b && contains(groupA, a) != contains(groupA, b) {
				c.blocked[a+">"+b] = true
			}
		}
	}
}

func (c *cluster) heal()           { c.blocked = map[string]bool{} }
func (c *cluster) crash(id string) { c.down[id] = true }
func (c *cluster) restart(id string) {
	delete(c.down, id)
	c.start(id)
}

func (c *cluster) assertOneLeaderPerTerm() {
	c.t.Helper()
	for term, set := range c.leaders {
		if len(set) > 1 {
			var ids []string
			for id := range set {
				ids = append(ids, id)
			}
			sort.Strings(ids)
			c.t.Fatalf("term %d had leaders %v", term, ids)
		}
	}
}

func (c *cluster) allApplied(count int) bool {
	for _, id := range c.ids {
		if len(c.applied[id]) != count {
			return false
		}
	}
	return true
}

func (c *cluster) electLeader() *Node {
	c.t.Helper()
	if !c.until(func() bool { return c.leader() != nil }) {
		c.t.Fatal("no leader was elected")
	}
	return c.leader()
}

func (c *cluster) others(id string) []string {
	var out []string
	for _, i := range c.ids {
		if i != id {
			out = append(out, i)
		}
	}
	return out
}

func commands(log []Entry) []any {
	out := []any{}
	for _, e := range log {
		out = append(out, e.Command)
	}
	return out
}

func expectEqual(t *testing.T, got, want any, what string) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%s: got %#v, want %#v", what, got, want)
	}
}

func expect(t *testing.T, ok bool, msg string) {
	t.Helper()
	if !ok {
		t.Fatal(msg)
	}
}

// ---------------------------------------------------------------- election

func TestNewNodeIsFollowerInTermZeroWithEmptyLog(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 3, 1)
	n := c.nodes["n1"]
	expectEqual(t, n.Role(), Follower, "role")
	expectEqual(t, n.Term(), 0, "term")
	expectEqual(t, n.VotedFor(), "", "votedFor")
	expectEqual(t, len(n.Log()), 0, "log length")
	expectEqual(t, n.CommitIndex(), 0, "commitIndex")
}

func TestThreeNodeClusterElectsOneLeaderAndOthersFollowIt(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 3, 1)
	leader := c.electLeader()
	c.run(500)
	expectEqual(t, len(c.leaderIDs()), 1, "leader count")
	expect(t, leader.Term() >= 1, "leader term >= 1")
	for _, id := range c.ids {
		n := c.nodes[id]
		expectEqual(t, n.Term(), leader.Term(), id+" term")
		expectEqual(t, n.LeaderID(), leader.ID(), id+" leaderID")
		if n != leader {
			expectEqual(t, n.Role(), Follower, id+" role")
		}
	}
	c.assertOneLeaderPerTerm()
}

func TestSingleNodeClusterElectsItselfAndCommitsAlone(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 1, 1)
	leader := c.electLeader()
	r := leader.Propose("solo")
	expect(t, r.OK, "propose ok")
	expectEqual(t, leader.CommitIndex(), 1, "commitIndex")
	expectEqual(t, c.applied["n1"], []any{"solo"}, "applied")
}

func TestElectionWorksForManySeedsAndSizesWithOneLeaderPerTerm(t *testing.T) {
	defer guard(t)
	for _, size := range []int{3, 5} {
		for seed := uint64(1); seed <= 12; seed++ {
			c := newCluster(t, size, seed)
			c.electLeader()
			c.run(300)
			c.assertOneLeaderPerTerm()
		}
	}
}

func TestLeaderThatLosesContactIsReplacedAndStepsDownOnReturn(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 3, 1)
	old := c.electLeader()
	c.isolate(old.ID())
	freshLeader := func() *Node {
		for _, id := range c.up() {
			if id != old.ID() && c.nodes[id].Role() == Leader {
				return c.nodes[id]
			}
		}
		return nil
	}
	expect(t, c.until(func() bool { return freshLeader() != nil }), "no failover")
	fresh := freshLeader()
	expect(t, fresh.Term() > old.Term(), "fresh term is higher")
	c.heal()
	expect(t, c.until(func() bool { return len(c.leaderIDs()) == 1 }), "old leader did not step down")
	expectEqual(t, c.leader().ID(), fresh.ID(), "leader after heal")
	expectEqual(t, c.nodes[old.ID()].Role(), Follower, "old role")
	expectEqual(t, c.nodes[old.ID()].Term(), fresh.Term(), "old term")
	c.assertOneLeaderPerTerm()
}

func TestIsolatedNodeKeepsRaisingItsTermButCannotBecomeLeader(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 3, 1)
	c.electLeader()
	var loner string
	for _, id := range c.ids {
		if c.nodes[id].Role() != Leader {
			loner = id
			break
		}
	}
	c.isolate(loner)
	c.run(2000)
	expect(t, c.nodes[loner].Role() != Leader, "isolated node became leader")
	expect(t, c.nodes[loner].Term() > 1, "isolated node term did not rise")
}

func TestWithoutAMajorityThereIsNoLeader(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 5, 1)
	c.partition("n1", "n2")
	c.run(3000)
	for _, id := range c.leaderIDs() {
		expect(t, id == "n3" || id == "n4" || id == "n5", "minority leader "+id)
	}
}

// ---------------------------------------------------------------- replication

func TestProposalsOnAFollowerAreRefusedAndNameTheLeader(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 3, 1)
	leader := c.electLeader()
	c.run(200)
	follower := c.nodes[c.others(leader.ID())[0]]
	expectEqual(t, follower.Propose("x"), ProposeResult{OK: false, LeaderID: leader.ID()}, "propose on follower")
	expectEqual(t, len(follower.Log()), 0, "follower log length")
}

func TestCommittedEntryReachesEveryNodeInOrderExactlyOnce(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 3, 1)
	leader := c.electLeader()
	cmds := []any{"a", "b", map[string]any{"n": 3}}
	for i, cmd := range cmds {
		r := leader.Propose(cmd)
		expect(t, r.OK && r.Term == leader.Term(), "propose result")
		expectEqual(t, r.Index, i+1, "index")
	}
	expect(t, c.until(func() bool { return c.allApplied(3) }), "entries not applied everywhere")
	for _, id := range c.ids {
		expectEqual(t, c.applied[id], cmds, id+" applied")
	}
	c.run(300)
	for _, id := range c.ids {
		expectEqual(t, len(c.applied[id]), 3, id+" applied count")
	}
	expectEqual(t, leader.CommitIndex(), 3, "commitIndex")
	expectEqual(t, commands(leader.Log()), cmds, "leader log")
}

func TestLeaderWaitsForAMajorityBeforeCommitting(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 5, 1)
	leader := c.electLeader()
	c.run(200)
	others := c.others(leader.ID())
	c.partition(leader.ID(), others[0]) // leader plus one: only 2 of 5
	r := leader.Propose("not yet")
	expect(t, r.OK, "propose ok")
	c.run(1000)
	expectEqual(t, leader.CommitIndex(), 0, "commitIndex")
	expectEqual(t, len(c.applied[leader.ID()]), 0, "applied")
}

func TestCommitsSucceedWithAMinorityOfNodesDown(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 5, 1)
	leader := c.electLeader()
	others := c.others(leader.ID())
	c.crash(others[0])
	c.crash(others[1])
	leader.Propose("still works")
	expect(t, c.until(func() bool { return leader.CommitIndex() == 1 }), "no commit")
	expectEqual(t, c.applied[leader.ID()], []any{"still works"}, "applied")
}

func TestFollowerThatMissedEntriesCatchesUpAfterItReconnects(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 3, 1)
	leader := c.electLeader()
	lagger := c.others(leader.ID())[0]
	c.isolate(lagger)
	for i := 0; i < 5; i++ {
		leader.Propose(fmt.Sprintf("e%d", i))
	}
	c.run(300)
	expectEqual(t, len(c.nodes[lagger].Log()), 0, "lagger log length")
	c.heal()
	expect(t, c.until(func() bool { return len(c.applied[lagger]) == 5 }), "follower did not catch up")
	expectEqual(t, c.applied[lagger], []any{"e0", "e1", "e2", "e3", "e4"}, "lagger applied")
	expectEqual(t, len(c.leaderIDs()), 1, "leader count")
}

// ---------------------------------------------------------------- safety

func TestEntryOnlyOnADeposedMinorityLeaderIsDiscardedAndCommittedEntriesSurvive(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 5, 1)
	old := c.electLeader()
	old.Propose("committed-1")
	expect(t, c.until(func() bool { return c.allApplied(1) }), "first entry not applied")

	buddy := c.others(old.ID())[0]
	var majority []string
	for _, id := range c.ids {
		if id != old.ID() && id != buddy {
			majority = append(majority, id)
		}
	}
	c.partition(old.ID(), buddy)
	expect(t, old.Propose("lost").OK, "old leader propose")
	c.run(500)
	expectEqual(t, old.CommitIndex(), 1, "minority leader must not commit")

	majorityLeader := func() *Node {
		for _, id := range majority {
			if c.nodes[id].Role() == Leader {
				return c.nodes[id]
			}
		}
		return nil
	}
	expect(t, c.until(func() bool { return majorityLeader() != nil }), "majority side elected no leader")
	majorityLeader().Propose("committed-2")
	expect(t, c.until(func() bool {
		for _, id := range majority {
			if len(c.applied[id]) != 2 {
				return false
			}
		}
		return true
	}), "majority did not apply")

	c.heal()
	expect(t, c.until(func() bool { return c.allApplied(2) }), "cluster did not converge")
	want := []any{"committed-1", "committed-2"}
	for _, id := range c.ids {
		expectEqual(t, c.applied[id], want, id+" applied")
		expectEqual(t, commands(c.nodes[id].Log()), want, id+" log")
	}
	expectEqual(t, len(c.leaderIDs()), 1, "leader count")
	c.assertOneLeaderPerTerm()
}

func TestNodeWithAStaleLogCannotWinAnElection(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 3, 1)
	leader := c.electLeader()
	stale := c.others(leader.ID())[0]
	c.isolate(stale)
	leader.Propose("x")
	leader.Propose("y")
	c.run(300)
	c.run(1000) // stale keeps campaigning with a higher term
	c.heal()
	expect(t, c.until(func() bool { return len(c.leaderIDs()) == 1 && c.allApplied(2) }), "no convergence")
	want := []any{"x", "y"}
	expectEqual(t, commands(c.leader().Log()), want, "leader log")
	expectEqual(t, c.applied[stale], want, "stale applied")
	c.assertOneLeaderPerTerm()
}

type nopStorage struct{}

func (nopStorage) Load() (PersistentState, bool) { return PersistentState{}, false }
func (nopStorage) Save(PersistentState)          {}

func TestNodeVotesForAtMostOneCandidatePerTerm(t *testing.T) {
	defer guard(t)
	type sentMsg struct {
		to string
		m  Message
	}
	var sent []sentMsg
	// Drive one node directly: two candidates ask for the same term.
	solo := NewNode(Config{
		ID: "v", Peers: []string{"x", "y"}, Storage: nopStorage{},
		Send: func(to string, m Message) { sent = append(sent, sentMsg{to, m}) },
	})
	ask := func(candidate string) Message {
		return Message{Type: MsgRequestVote, Term: 5, CandidateID: candidate}
	}
	solo.Receive("x", ask("x"))
	solo.Receive("y", ask("y"))
	var grants []sentMsg
	for _, s := range sent {
		if s.m.Type == MsgVoteReply && s.m.Granted {
			grants = append(grants, s)
		}
	}
	expectEqual(t, len(grants), 1, "grants")
	expectEqual(t, grants[0].to, "x", "granted to")
	expectEqual(t, solo.VotedFor(), "x", "votedFor")
	expectEqual(t, solo.Term(), 5, "term")
}

// ---------------------------------------------------------------- persistence

func TestPersistentStateIsWrittenInTheDocumentedShape(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 3, 1)
	leader := c.electLeader()
	leader.Propose("keep")
	c.run(200)
	saved := c.storage[leader.ID()].data
	expectEqual(t, saved.CurrentTerm, leader.Term(), "currentTerm")
	expectEqual(t, saved.VotedFor, leader.ID(), "votedFor")
	expectEqual(t, saved.Log, []Entry{{Term: leader.Term(), Command: "keep"}}, "log")
}

func TestRestartedNodeKeepsTermVoteAndLogAndRejoinsWithoutDisruption(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 3, 1)
	leader := c.electLeader()
	leader.Propose("one")
	expect(t, c.until(func() bool { return c.allApplied(1) }), "first entry not applied")
	follower := c.others(leader.ID())[0]
	beforeTerm, beforeVote := c.nodes[follower].Term(), c.nodes[follower].VotedFor()
	c.crash(follower)
	leader.Propose("two")
	c.run(200)
	c.restart(follower)
	reborn := c.nodes[follower]
	expectEqual(t, reborn.Role(), Follower, "role")
	expectEqual(t, reborn.Term(), beforeTerm, "term")
	expectEqual(t, reborn.VotedFor(), beforeVote, "votedFor")
	expectEqual(t, commands(reborn.Log()), []any{"one"}, "log")
	expect(t, c.until(func() bool { return len(c.applied[follower]) == 2 }), "restarted node did not catch up")
	expectEqual(t, c.leader().ID(), leader.ID(), "leader")
	expectEqual(t, c.leader().Term(), leader.Term(), "a returning node must not force a new election")
}

func TestWholeClusterCanCrashAndRestartWithoutLosingCommittedEntries(t *testing.T) {
	defer guard(t)
	c := newCluster(t, 3, 1)
	leader := c.electLeader()
	leader.Propose("durable")
	expect(t, c.until(func() bool { return c.allApplied(1) }), "entry not applied")
	for _, id := range c.ids {
		c.crash(id)
	}
	for _, id := range c.ids {
		c.restart(id)
	}
	again := c.electLeader()
	expect(t, again.Term() > leader.Term(), "term must rise after restart")
	again.Propose("after")
	want := []any{"durable", "after"}
	expect(t, c.until(func() bool {
		for _, id := range c.ids {
			if !reflect.DeepEqual(c.applied[id], want) {
				return false
			}
		}
		return true
	}), "state lost across restart")
	c.assertOneLeaderPerTerm()
}
