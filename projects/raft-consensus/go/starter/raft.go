// Package raftconsensus: implement a Raft node. See the project README for the contract.
package raftconsensus

import "time"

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
// Add the fields you need.
type Node struct{}

// NewNode creates a follower, restoring its state from cfg.Storage.
// Defaults: Random math/rand.Float64, ElectionTimeout 150ms to 300ms, Heartbeat 50ms, Apply a no-op.
func NewNode(cfg Config) *Node { panic("TODO: NewNode") }

// ID returns the node id.
func (n *Node) ID() string { panic("TODO: ID") }

// Role returns follower, candidate or leader.
func (n *Node) Role() Role { panic("TODO: Role") }

// Term returns the current term.
func (n *Node) Term() int { panic("TODO: Term") }

// VotedFor returns the candidate voted for in the current term, or "".
func (n *Node) VotedFor() string { panic("TODO: VotedFor") }

// LeaderID returns the last known leader, or "".
func (n *Node) LeaderID() string { panic("TODO: LeaderID") }

// CommitIndex returns the highest committed log index.
func (n *Node) CommitIndex() int { panic("TODO: CommitIndex") }

// Log returns a copy of the log.
func (n *Node) Log() []Entry { panic("TODO: Log") }

// Tick advances the node's clock.
func (n *Node) Tick(d time.Duration) { panic("TODO: Tick") }

// Receive handles a message that a peer sent with Send.
func (n *Node) Receive(from string, m Message) { panic("TODO: Receive") }

// Propose appends a command on the leader. On any other node it returns OK=false and the last known leader.
func (n *Node) Propose(command any) ProposeResult { panic("TODO: Propose") }
