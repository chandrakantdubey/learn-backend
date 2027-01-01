// Package raftconsensus implements a Raft node: leader election, log replication, persistence.
// Time is driven by Tick and messages by Receive, so a test can run it deterministically.
package raftconsensus

import (
	"math/rand"
	"time"
)

// Role is the state of a node.
type Role string

const (
	Follower  Role = "follower"
	Candidate Role = "candidate"
	Leader    Role = "leader"
)

// Entry is one log entry. Entry i of the log has index i+1.
type Entry struct {
	Term    int
	Command any
}

// PersistentState is what a node must save before any dependent message leaves.
// VotedFor is "" when the node has not voted in CurrentTerm.
type PersistentState struct {
	CurrentTerm int
	VotedFor    string
	Log         []Entry
}

// Storage persists the node state. Save is synchronous.
type Storage interface {
	// Load returns the last saved state. ok is false when nothing was saved yet.
	Load() (state PersistentState, ok bool)
	Save(state PersistentState)
}

// Message types.
const (
	MsgRequestVote   = "requestVote"
	MsgVoteReply     = "voteReply"
	MsgAppendEntries = "appendEntries"
	MsgAppendReply   = "appendReply"
)

// Message is the wire message between nodes. Type selects which fields are used.
type Message struct {
	Type string
	Term int

	// requestVote
	CandidateID  string
	LastLogIndex int
	LastLogTerm  int

	// voteReply
	Granted bool

	// appendEntries
	LeaderID     string
	PrevLogIndex int
	PrevLogTerm  int
	Entries      []Entry
	LeaderCommit int

	// appendReply
	Success    bool
	MatchIndex int
}

// Config configures a node.
type Config struct {
	ID    string
	Peers []string // the other nodes; cluster size is len(Peers)+1
	// Send delivers a message to a peer. It may lose or reorder it, and it may be called
	// from inside Tick, Receive and Propose.
	Send    func(to string, m Message)
	Storage Storage
	// Random returns a number in [0, 1). Default: math/rand.Float64.
	Random func() float64
	// ElectionTimeout is the [min, max] range. Default: 150ms to 300ms.
	ElectionTimeout [2]time.Duration
	// Heartbeat is the leader heartbeat interval. Default: 50ms.
	Heartbeat time.Duration
	// Apply is called once per committed entry, in log order.
	Apply func(command any, index int)
}

// ProposeResult is the outcome of Propose.
type ProposeResult struct {
	OK       bool
	Index    int    // when OK
	Term     int    // when OK
	LeaderID string // when !OK: last known leader, "" if unknown
}

// Node is one Raft node. It is not safe for concurrent use; call it from one goroutine.
type Node struct {
	id      string
	peers   []string
	send    func(string, Message)
	storage Storage
	random  func() float64
	lo, hi  time.Duration
	hbEvery time.Duration
	apply   func(any, int)

	currentTerm int
	votedFor    string
	log         []Entry

	role        Role
	leaderID    string
	commitIndex int
	lastApplied int
	votes       map[string]bool
	nextIndex   map[string]int
	matchIndex  map[string]int

	electionElapsed  time.Duration
	heartbeatElapsed time.Duration
	electionTimeout  time.Duration
	majority         int
}

// NewNode creates a follower, restoring its state from cfg.Storage.
func NewNode(cfg Config) *Node {
	n := &Node{
		id:         cfg.ID,
		peers:      append([]string(nil), cfg.Peers...),
		send:       cfg.Send,
		storage:    cfg.Storage,
		random:     cfg.Random,
		lo:         cfg.ElectionTimeout[0],
		hi:         cfg.ElectionTimeout[1],
		hbEvery:    cfg.Heartbeat,
		apply:      cfg.Apply,
		role:       Follower,
		votes:      map[string]bool{},
		nextIndex:  map[string]int{},
		matchIndex: map[string]int{},
	}
	if n.random == nil {
		n.random = rand.Float64
	}
	if n.lo == 0 && n.hi == 0 {
		n.lo, n.hi = 150*time.Millisecond, 300*time.Millisecond
	}
	if n.hbEvery == 0 {
		n.hbEvery = 50 * time.Millisecond
	}
	if n.apply == nil {
		n.apply = func(any, int) {}
	}
	if saved, ok := n.storage.Load(); ok {
		n.currentTerm = saved.CurrentTerm
		n.votedFor = saved.VotedFor
		n.log = cloneEntries(saved.Log)
	}
	n.electionTimeout = n.pickTimeout()
	n.majority = (len(n.peers)+1)/2 + 1
	return n
}

// ID returns the node id.
func (n *Node) ID() string { return n.id }

// Role returns follower, candidate or leader.
func (n *Node) Role() Role { return n.role }

// Term returns the current term.
func (n *Node) Term() int { return n.currentTerm }

// VotedFor returns the candidate voted for in the current term, or "".
func (n *Node) VotedFor() string { return n.votedFor }

// LeaderID returns the last known leader, or "".
func (n *Node) LeaderID() string { return n.leaderID }

// CommitIndex returns the highest committed log index.
func (n *Node) CommitIndex() int { return n.commitIndex }

// Log returns a copy of the log.
func (n *Node) Log() []Entry { return cloneEntries(n.log) }

// Tick advances the node's clock.
func (n *Node) Tick(d time.Duration) {
	if n.role == Leader {
		n.heartbeatElapsed += d
		if n.heartbeatElapsed >= n.hbEvery {
			n.heartbeatElapsed = 0
			for _, p := range n.peers {
				n.replicate(p)
			}
		}
		return
	}
	n.electionElapsed += d
	if n.electionElapsed >= n.electionTimeout {
		n.startElection()
	}
}

// Receive handles a message that a peer sent with Send.
func (n *Node) Receive(from string, m Message) {
	switch m.Type {
	case MsgRequestVote:
		n.onRequestVote(from, m)
	case MsgVoteReply:
		n.onVoteReply(from, m)
	case MsgAppendEntries:
		n.onAppendEntries(from, m)
	case MsgAppendReply:
		n.onAppendReply(from, m)
	}
}

// Propose appends a command on the leader. On any other node it returns OK=false and the last known leader.
func (n *Node) Propose(command any) ProposeResult {
	if n.role != Leader {
		return ProposeResult{OK: false, LeaderID: n.leaderID}
	}
	n.log = append(n.log, Entry{Term: n.currentTerm, Command: cloneValue(command)})
	n.persist()
	for _, p := range n.peers {
		n.replicate(p)
	}
	n.advanceCommit()
	return ProposeResult{OK: true, Index: len(n.log), Term: n.currentTerm}
}

func (n *Node) pickTimeout() time.Duration {
	return n.lo + time.Duration(n.random()*float64(n.hi-n.lo))
}

func (n *Node) persist() {
	n.storage.Save(PersistentState{CurrentTerm: n.currentTerm, VotedFor: n.votedFor, Log: cloneEntries(n.log)})
}

func (n *Node) resetElectionTimer() {
	n.electionElapsed = 0
	n.electionTimeout = n.pickTimeout()
}

func (n *Node) lastLogIndex() int { return len(n.log) }

func (n *Node) lastLogTerm() int {
	if len(n.log) == 0 {
		return 0
	}
	return n.log[len(n.log)-1].Term
}

func (n *Node) stepDown(term int) {
	if term > n.currentTerm {
		n.currentTerm = term
		n.votedFor = ""
		n.persist()
	}
	if n.role != Follower {
		n.role = Follower
		n.resetElectionTimer()
	}
}

func (n *Node) startElection() {
	n.role = Candidate
	n.currentTerm++
	n.votedFor = n.id
	n.leaderID = ""
	n.votes = map[string]bool{n.id: true}
	n.persist()
	n.resetElectionTimer()
	if len(n.votes) >= n.majority {
		n.becomeLeader()
		return
	}
	for _, p := range n.peers {
		n.send(p, Message{
			Type:         MsgRequestVote,
			Term:         n.currentTerm,
			CandidateID:  n.id,
			LastLogIndex: n.lastLogIndex(),
			LastLogTerm:  n.lastLogTerm(),
		})
	}
}

func (n *Node) becomeLeader() {
	n.role = Leader
	n.leaderID = n.id
	n.heartbeatElapsed = 0
	for _, p := range n.peers {
		n.nextIndex[p] = len(n.log) + 1
		n.matchIndex[p] = 0
	}
	for _, p := range n.peers {
		n.replicate(p)
	}
	n.advanceCommit()
}

func (n *Node) replicate(peer string) {
	prev := n.nextIndex[peer] - 1
	prevTerm := 0
	if prev > 0 {
		prevTerm = n.log[prev-1].Term
	}
	n.send(peer, Message{
		Type:         MsgAppendEntries,
		Term:         n.currentTerm,
		LeaderID:     n.id,
		PrevLogIndex: prev,
		PrevLogTerm:  prevTerm,
		Entries:      cloneEntries(n.log[prev:]),
		LeaderCommit: n.commitIndex,
	})
}

func (n *Node) applyCommitted() {
	for n.lastApplied < n.commitIndex {
		n.lastApplied++
		n.apply(cloneValue(n.log[n.lastApplied-1].Command), n.lastApplied)
	}
}

func (n *Node) advanceCommit() {
	for i := len(n.log); i > n.commitIndex; i-- {
		if n.log[i-1].Term != n.currentTerm {
			break // only commit entries of the current term by counting
		}
		count := 1
		for _, p := range n.peers {
			if n.matchIndex[p] >= i {
				count++
			}
		}
		if count >= n.majority {
			n.commitIndex = i
			n.applyCommitted()
			break
		}
	}
}

func (n *Node) onRequestVote(from string, m Message) {
	if m.Term > n.currentTerm {
		n.stepDown(m.Term)
	}
	granted := false
	if m.Term == n.currentTerm && (n.votedFor == "" || n.votedFor == m.CandidateID) {
		upToDate := m.LastLogTerm > n.lastLogTerm() ||
			(m.LastLogTerm == n.lastLogTerm() && m.LastLogIndex >= n.lastLogIndex())
		if upToDate {
			granted = true
			n.votedFor = m.CandidateID
			n.persist()
			n.resetElectionTimer()
		}
	}
	n.send(from, Message{Type: MsgVoteReply, Term: n.currentTerm, Granted: granted})
}

func (n *Node) onVoteReply(from string, m Message) {
	if m.Term > n.currentTerm {
		n.stepDown(m.Term)
		return
	}
	if n.role != Candidate || m.Term != n.currentTerm || !m.Granted {
		return
	}
	n.votes[from] = true
	if len(n.votes) >= n.majority {
		n.becomeLeader()
	}
}

func (n *Node) appendReply(to string, success bool, match int) {
	n.send(to, Message{Type: MsgAppendReply, Term: n.currentTerm, Success: success, MatchIndex: match})
}

func (n *Node) onAppendEntries(from string, m Message) {
	if m.Term < n.currentTerm {
		n.appendReply(from, false, 0)
		return
	}
	n.stepDown(m.Term)
	n.leaderID = m.LeaderID
	n.resetElectionTimer()

	prev := m.PrevLogIndex
	if prev > len(n.log) || (prev > 0 && n.log[prev-1].Term != m.PrevLogTerm) {
		n.appendReply(from, false, 0)
		return
	}
	changed := false
	for i, entry := range m.Entries {
		index := prev + 1 + i
		if index <= len(n.log) && n.log[index-1].Term != entry.Term {
			n.log = n.log[:index-1]
			changed = true
		}
		if index > len(n.log) {
			n.log = append(n.log, Entry{Term: entry.Term, Command: cloneValue(entry.Command)})
			changed = true
		}
	}
	if changed {
		n.persist()
	}
	match := prev + len(m.Entries)
	if m.LeaderCommit > n.commitIndex {
		n.commitIndex = min(m.LeaderCommit, match)
		n.applyCommitted()
	}
	n.appendReply(from, true, match)
}

func (n *Node) onAppendReply(from string, m Message) {
	if m.Term > n.currentTerm {
		n.stepDown(m.Term)
		return
	}
	if n.role != Leader || m.Term != n.currentTerm {
		return
	}
	if m.Success {
		n.matchIndex[from] = max(n.matchIndex[from], m.MatchIndex)
		n.nextIndex[from] = n.matchIndex[from] + 1
		n.advanceCommit()
	} else {
		n.nextIndex[from] = max(1, n.nextIndex[from]-1)
		n.replicate(from)
	}
}

func cloneEntries(in []Entry) []Entry {
	out := make([]Entry, len(in))
	for i, e := range in {
		out[i] = Entry{Term: e.Term, Command: cloneValue(e.Command)}
	}
	return out
}

// cloneValue deep-copies JSON-like values: maps, slices and scalars.
func cloneValue(v any) any {
	switch x := v.(type) {
	case map[string]any:
		out := make(map[string]any, len(x))
		for k, e := range x {
			out[k] = cloneValue(e)
		}
		return out
	case []any:
		out := make([]any, len(x))
		for i, e := range x {
			out[i] = cloneValue(e)
		}
		return out
	default:
		return v
	}
}
