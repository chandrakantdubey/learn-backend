// Package multiplayergame is an authoritative, deterministic arena shooter:
// a seeded world simulation and a newline-delimited JSON TCP server.
package multiplayergame

import "errors"

// Game constants. Speeds are per second; the world scales them by tickMs.
const (
	PlayerSpeed       = 200.0
	PlayerRadius      = 15.0
	BulletSpeed       = 500.0
	BulletTTLTicks    = 40
	BulletDamage      = 25
	MaxHP             = 100
	ShotCooldownTicks = 5
	RespawnTicks      = 40
	ViewRadius        = 300.0

	// MaxLine is the longest unterminated line a client may have buffered.
	MaxLine = 4096
)

var (
	// ErrDuplicatePlayer is returned by Join for an id that is already in the world.
	ErrDuplicatePlayer = errors.New("player already joined")
	// ErrUnknownPlayer is returned by Snapshot for an id that is not in the world.
	ErrUnknownPlayer = errors.New("unknown player")
)

// ---------------------------------------------------------------- RNG

// Rng is the mulberry32 generator.
type Rng struct {
	// TODO: add the generator state.
}

// NewRng returns a generator for seed. Only the low 32 bits of the seed are used.
func NewRng(seed int) *Rng { panic("TODO: NewRng") }

// Next returns a number in [0, 1).
func (r *Rng) Next() float64 { panic("TODO: Rng.Next") }

// Int returns floor(Next() * n).
func (r *Rng) Int(n int) int { panic("TODO: Rng.Int") }

// ---------------------------------------------------------------- world types

// Point is a position in the world.
type Point struct {
	X, Y float64
}

// WorldOptions configures a world. Zero Width, Height and TickMs select the
// defaults 1000, 1000 and 50. Seed is used as given.
type WorldOptions struct {
	Width, Height float64
	Seed          int
	TickMs        float64
}

// InputResult reports whether an input was accepted.
type InputResult struct {
	Accepted bool
	Reason   string
}

// Self is the receiving player's own view.
type Self struct {
	ID     string  `json:"id"`
	Name   string  `json:"name"`
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	HP     int     `json:"hp"`
	Score  int     `json:"score"`
	Alive  bool    `json:"alive"`
	AckSeq int64   `json:"ackSeq"`
}

// PublicPlayer is another player as seen in a snapshot.
type PublicPlayer struct {
	ID    string  `json:"id"`
	Name  string  `json:"name"`
	X     float64 `json:"x"`
	Y     float64 `json:"y"`
	HP    int     `json:"hp"`
	Alive bool    `json:"alive"`
}

// BulletView is a bullet as seen in a snapshot.
type BulletView struct {
	ID    int     `json:"id"`
	Owner string  `json:"owner"`
	X     float64 `json:"x"`
	Y     float64 `json:"y"`
}

// LeaderboardEntry is one row of the top-5 table.
type LeaderboardEntry struct {
	Name  string `json:"name"`
	Score int    `json:"score"`
}

// Snapshot is what one player is allowed to see.
type Snapshot struct {
	Tick        int                `json:"tick"`
	You         Self               `json:"you"`
	Players     []PublicPlayer     `json:"players"`
	Bullets     []BulletView       `json:"bullets"`
	Leaderboard []LeaderboardEntry `json:"leaderboard"`
}

// Vec is a 2D vector.
type Vec struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// MoveIntent is a persistent movement direction (length at most 1).
type MoveIntent struct {
	DX float64 `json:"dx"`
	DY float64 `json:"dy"`
}

// PlayerState is the complete internal state of a player.
type PlayerState struct {
	ID           string     `json:"id"`
	Name         string     `json:"name"`
	X            float64    `json:"x"`
	Y            float64    `json:"y"`
	HP           int        `json:"hp"`
	Score        int        `json:"score"`
	Alive        bool       `json:"alive"`
	AckSeq       int64      `json:"ackSeq"`
	Move         MoveIntent `json:"move"`
	Shot         *Vec       `json:"shot"`
	LastShotTick *int       `json:"lastShotTick"`
	RespawnTick  int        `json:"respawnTick"`
}

// BulletState is the complete internal state of a bullet.
type BulletState struct {
	ID    int     `json:"id"`
	Owner string  `json:"owner"`
	X     float64 `json:"x"`
	Y     float64 `json:"y"`
	VX    float64 `json:"vx"`
	VY    float64 `json:"vy"`
	Age   int     `json:"age"`
}

// State is the whole world as plain data. Two worlds with the same seed and
// the same inputs have equal States.
type State struct {
	Tick    int           `json:"tick"`
	Players []PlayerState `json:"players"`
	Bullets []BulletState `json:"bullets"`
}

// ---------------------------------------------------------------- world

// ---------------------------------------------------------------- world

// World is the deterministic simulation. It must be safe for concurrent use:
// the server calls it from connection goroutines and from the tick.
type World struct {
	// TODO: add fields (a mutex, players in join order, bullets, the RNG, the tick).
}

// NewWorld creates an empty world.
func NewWorld(opts WorldOptions) *World { panic("TODO: NewWorld") }

// Join adds a player. A nil spawn draws the position from the world's RNG.
// It returns an error wrapping ErrDuplicatePlayer for an id in use.
func (w *World) Join(id, name string, spawn *Point) error { panic("TODO: World.Join") }

// Leave removes a player. Their bullets keep flying.
func (w *World) Leave(id string) { panic("TODO: World.Leave") }

// Input validates and applies one input message: a map holding "seq",
// optionally "dx", "dy" and "shoot" (a map with "x" and "y"), as decoded from
// JSON (numbers are float64) or built by hand (any Go number type). The call is
// atomic: a rejected input changes nothing.
func (w *World) Input(id string, msg map[string]any) InputResult { panic("TODO: World.Input") }

// Tick advances the world one step and returns the new tick number.
func (w *World) Tick() int { panic("TODO: World.Tick") }

// Snapshot returns what player id may see: entities within ViewRadius.
// It returns an error wrapping ErrUnknownPlayer for an unknown id.
func (w *World) Snapshot(id string) (Snapshot, error) { panic("TODO: World.Snapshot") }

// State returns a deep copy of the whole world.
func (w *World) State() State { panic("TODO: World.State") }

// ---------------------------------------------------------------- server

// ServerOptions configures a GameServer. Zero TickMs, Width and Height select
// 50, 1000 and 1000. Seed is used as given.
type ServerOptions struct {
	TickMs        float64
	Seed          int
	Width, Height float64
}

// GameServer speaks newline-delimited JSON over TCP.
type GameServer struct {
	// TODO: add fields (world, clients, listener, ticker, a WaitGroup).
}

// NewGameServer creates a server that is not yet listening.
func NewGameServer(opts ServerOptions) *GameServer { panic("TODO: NewGameServer") }

// World returns the simulation, for tests and tools.
func (s *GameServer) World() *World { panic("TODO: GameServer.World") }

// Tick advances the world once and sends every joined client a snapshot.
func (s *GameServer) Tick() { panic("TODO: GameServer.Tick") }

// Start runs Tick every tickMs until Stop or Close.
func (s *GameServer) Start() { panic("TODO: GameServer.Start") }

// Stop halts the timer started by Start.
func (s *GameServer) Stop() { panic("TODO: GameServer.Stop") }

// Listen binds 127.0.0.1:port (0 picks a free port) and returns the port.
func (s *GameServer) Listen(port int) (int, error) { panic("TODO: GameServer.Listen") }

// Close stops the timer, closes the listener and every connection, and waits
// for the server's goroutines.
func (s *GameServer) Close() error { panic("TODO: GameServer.Close") }
