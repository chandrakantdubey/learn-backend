// Package multiplayergame is an authoritative, deterministic arena shooter:
// a seeded world simulation and a newline-delimited JSON TCP server.
package multiplayergame

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net"
	"sort"
	"strconv"
	"sync"
	"time"
)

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
	a uint32
}

// NewRng returns a generator for seed. Only the low 32 bits of the seed are used.
func NewRng(seed int) *Rng {
	return &Rng{a: uint32(seed)}
}

// Next returns a number in [0, 1).
func (r *Rng) Next() float64 {
	r.a += 0x6d2b79f5
	t := (r.a ^ (r.a >> 15)) * (1 | r.a)
	t = (t + (t^(t>>7))*(61|t)) ^ t
	return float64(t^(t>>14)) / 4294967296
}

// Int returns floor(Next() * n).
func (r *Rng) Int(n int) int {
	return int(math.Floor(r.Next() * float64(n)))
}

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

type player struct {
	id, name     string
	x, y         float64
	hp, score    int
	alive        bool
	ackSeq       int64
	move         MoveIntent
	shot         *Vec
	hasShot      bool
	lastShotTick int
	respawnTick  int
}

type bullet struct {
	id     int
	owner  string
	x, y   float64
	vx, vy float64
	age    int
}

// World is the deterministic simulation. It is safe for concurrent use.
type World struct {
	mu           sync.Mutex
	width        float64
	height       float64
	rng          *Rng
	players      []*player
	byID         map[string]*player
	bullets      []*bullet
	tick         int
	nextBulletID int
	speedPerTick float64
	bulletPerTk  float64
}

// NewWorld creates an empty world.
func NewWorld(opts WorldOptions) *World {
	if opts.Width == 0 {
		opts.Width = 1000
	}
	if opts.Height == 0 {
		opts.Height = 1000
	}
	if opts.TickMs == 0 {
		opts.TickMs = 50
	}
	step := opts.TickMs / 1000
	return &World{
		width: opts.Width, height: opts.Height, rng: NewRng(opts.Seed),
		byID: map[string]*player{}, nextBulletID: 1,
		speedPerTick: PlayerSpeed * step, bulletPerTk: BulletSpeed * step,
	}
}

func clamp(v, lo, hi float64) float64 { return math.Min(hi, math.Max(lo, v)) }

func (w *World) randomSpawn() Point {
	x := 50 + w.rng.Int(int(w.width-100))
	y := 50 + w.rng.Int(int(w.height-100))
	return Point{float64(x), float64(y)}
}

// Join adds a player. A nil spawn draws the position from the world's RNG.
func (w *World) Join(id, name string, spawn *Point) error {
	w.mu.Lock()
	defer w.mu.Unlock()
	if _, ok := w.byID[id]; ok {
		return fmt.Errorf("%w: %s", ErrDuplicatePlayer, id)
	}
	at := Point{}
	if spawn != nil {
		at = *spawn
	} else {
		at = w.randomSpawn()
	}
	p := &player{id: id, name: name, x: at.X, y: at.Y, hp: MaxHP, alive: true}
	w.players = append(w.players, p)
	w.byID[id] = p
	return nil
}

// Leave removes a player. Their bullets keep flying.
func (w *World) Leave(id string) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if _, ok := w.byID[id]; !ok {
		return
	}
	delete(w.byID, id)
	for i, p := range w.players {
		if p.id == id {
			w.players = append(w.players[:i], w.players[i+1:]...)
			break
		}
	}
}

// number converts a decoded JSON value (or a Go number) to float64.
func number(v any) (float64, bool) {
	switch n := v.(type) {
	case float64:
		return n, true
	case float32:
		return float64(n), true
	case int:
		return float64(n), true
	case int32:
		return float64(n), true
	case int64:
		return float64(n), true
	case uint:
		return float64(n), true
	case uint32:
		return float64(n), true
	case uint64:
		return float64(n), true
	case json.Number:
		f, err := n.Float64()
		return f, err == nil
	}
	return 0, false
}

func finite(f float64) bool { return !math.IsNaN(f) && !math.IsInf(f, 0) }

// Input validates and applies one input message: a map holding "seq",
// optionally "dx", "dy" and "shoot" (a map with "x" and "y"). The call is
// atomic: a rejected input changes nothing.
func (w *World) Input(id string, msg map[string]any) InputResult {
	w.mu.Lock()
	defer w.mu.Unlock()
	p, ok := w.byID[id]
	if !ok {
		return InputResult{Reason: "unknown player"}
	}
	seqF, isNum := number(msg["seq"])
	if !isNum || !finite(seqF) || seqF != math.Floor(seqF) || seqF <= float64(p.ackSeq) || seqF > 1<<53 {
		return InputResult{Reason: "stale or invalid seq"}
	}
	var dx, dy float64
	for _, c := range []struct {
		key string
		out *float64
	}{{"dx", &dx}, {"dy", &dy}} {
		v := msg[c.key]
		if v == nil {
			continue
		}
		f, isNum := number(v)
		if !isNum || !finite(f) {
			return InputResult{Reason: "invalid movement vector"}
		}
		*c.out = f
	}
	var aim *Vec
	if s := msg["shoot"]; s != nil {
		m, isMap := s.(map[string]any)
		if !isMap {
			return InputResult{Reason: "invalid aim vector"}
		}
		sx, okx := number(m["x"])
		sy, oky := number(m["y"])
		if !okx || !oky || !finite(sx) || !finite(sy) || (sx == 0 && sy == 0) {
			return InputResult{Reason: "invalid aim vector"}
		}
		l := math.Hypot(sx, sy)
		aim = &Vec{sx / l, sy / l}
	}
	if l := math.Hypot(dx, dy); l > 1 {
		p.move = MoveIntent{dx / l, dy / l}
	} else {
		p.move = MoveIntent{dx, dy}
	}
	if aim != nil {
		p.shot = aim
	}
	p.ackSeq = int64(seqF)
	return InputResult{Accepted: true}
}

func closestApproach(a, b Point, c *player) (t, d float64) {
	dx, dy := b.X-a.X, b.Y-a.Y
	len2 := dx*dx + dy*dy
	if len2 != 0 {
		t = clamp(((c.x-a.X)*dx+(c.y-a.Y)*dy)/len2, 0, 1)
	}
	return t, math.Hypot(a.X+dx*t-c.x, a.Y+dy*t-c.y)
}

// Tick advances the world one step and returns the new tick number.
func (w *World) Tick() int {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.tick++
	// 1. respawns
	for _, p := range w.players {
		if !p.alive && w.tick >= p.respawnTick {
			at := w.randomSpawn()
			p.x, p.y, p.hp, p.alive = at.X, at.Y, MaxHP, true
		}
	}
	// 2. movement
	for _, p := range w.players {
		if !p.alive {
			continue
		}
		p.x = clamp(p.x+p.move.DX*w.speedPerTick, 0, w.width)
		p.y = clamp(p.y+p.move.DY*w.speedPerTick, 0, w.height)
	}
	// 3. shooting
	for _, p := range w.players {
		aim := p.shot
		p.shot = nil
		if !p.alive || aim == nil || (p.hasShot && w.tick-p.lastShotTick < ShotCooldownTicks) {
			continue
		}
		p.lastShotTick, p.hasShot = w.tick, true
		w.bullets = append(w.bullets, &bullet{
			id: w.nextBulletID, owner: p.id, x: p.x, y: p.y,
			vx: aim.X * w.bulletPerTk, vy: aim.Y * w.bulletPerTk,
		})
		w.nextBulletID++
	}
	// 4 and 5. bullets and expiry
	survivors := make([]*bullet, 0, len(w.bullets))
	for _, b := range w.bullets {
		from := Point{b.x, b.y}
		b.x += b.vx
		b.y += b.vy
		b.age++
		var target *player
		targetT := math.Inf(1)
		for _, p := range w.players {
			if !p.alive || p.id == b.owner {
				continue
			}
			t, d := closestApproach(from, Point{b.x, b.y}, p)
			if d <= PlayerRadius && t < targetT {
				target, targetT = p, t
			}
		}
		if target != nil {
			target.hp -= BulletDamage
			if target.hp <= 0 {
				target.hp = 0
				target.alive = false
				target.respawnTick = w.tick + RespawnTicks
				target.move = MoveIntent{}
				if owner, ok := w.byID[b.owner]; ok {
					owner.score++
				}
			}
			continue
		}
		if b.x < 0 || b.x > w.width || b.y < 0 || b.y > w.height || b.age >= BulletTTLTicks {
			continue
		}
		survivors = append(survivors, b)
	}
	w.bullets = survivors
	return w.tick
}

// Snapshot returns what player id may see: entities within ViewRadius.
func (w *World) Snapshot(id string) (Snapshot, error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	me, ok := w.byID[id]
	if !ok {
		return Snapshot{}, fmt.Errorf("%w: %s", ErrUnknownPlayer, id)
	}
	snap := Snapshot{
		Tick: w.tick,
		You: Self{ID: me.id, Name: me.name, X: me.x, Y: me.y, HP: me.hp, Score: me.score,
			Alive: me.alive, AckSeq: me.ackSeq},
		Players:     []PublicPlayer{},
		Bullets:     []BulletView{},
		Leaderboard: []LeaderboardEntry{},
	}
	for _, p := range w.players {
		if p.id != id && math.Hypot(me.x-p.x, me.y-p.y) <= ViewRadius {
			snap.Players = append(snap.Players, PublicPlayer{p.id, p.name, p.x, p.y, p.hp, p.alive})
		}
	}
	for _, b := range w.bullets {
		if math.Hypot(me.x-b.x, me.y-b.y) <= ViewRadius {
			snap.Bullets = append(snap.Bullets, BulletView{b.id, b.owner, b.x, b.y})
		}
	}
	for _, p := range w.players {
		snap.Leaderboard = append(snap.Leaderboard, LeaderboardEntry{p.name, p.score})
	}
	sort.SliceStable(snap.Leaderboard, func(i, j int) bool {
		a, b := snap.Leaderboard[i], snap.Leaderboard[j]
		if a.Score != b.Score {
			return a.Score > b.Score
		}
		return a.Name < b.Name
	})
	if len(snap.Leaderboard) > 5 {
		snap.Leaderboard = snap.Leaderboard[:5]
	}
	return snap, nil
}

// State returns a deep copy of the whole world.
func (w *World) State() State {
	w.mu.Lock()
	defer w.mu.Unlock()
	st := State{Tick: w.tick, Players: []PlayerState{}, Bullets: []BulletState{}}
	for _, p := range w.players {
		ps := PlayerState{
			ID: p.id, Name: p.name, X: p.x, Y: p.y, HP: p.hp, Score: p.score, Alive: p.alive,
			AckSeq: p.ackSeq, Move: p.move, RespawnTick: p.respawnTick,
		}
		if p.shot != nil {
			v := *p.shot
			ps.Shot = &v
		}
		if p.hasShot {
			l := p.lastShotTick
			ps.LastShotTick = &l
		}
		st.Players = append(st.Players, ps)
	}
	for _, b := range w.bullets {
		st.Bullets = append(st.Bullets, BulletState{b.id, b.owner, b.x, b.y, b.vx, b.vy, b.age})
	}
	return st
}

// ---------------------------------------------------------------- server

// ServerOptions configures a GameServer. Zero TickMs, Width and Height select
// 50, 1000 and 1000. Seed is used as given.
type ServerOptions struct {
	TickMs        float64
	Seed          int
	Width, Height float64
}

type client struct {
	conn   net.Conn
	id     string
	joined bool
	wmu    sync.Mutex
}

// GameServer speaks newline-delimited JSON over TCP.
type GameServer struct {
	world  *World
	tickMs float64
	width  float64
	height float64

	mu      sync.Mutex // serializes message handling and ticks
	clients map[*client]struct{}
	nextID  int
	ln      net.Listener
	stopCh  chan struct{}
	closed  bool
	wg      sync.WaitGroup
}

// NewGameServer creates a server that is not yet listening.
func NewGameServer(opts ServerOptions) *GameServer {
	if opts.TickMs == 0 {
		opts.TickMs = 50
	}
	if opts.Width == 0 {
		opts.Width = 1000
	}
	if opts.Height == 0 {
		opts.Height = 1000
	}
	return &GameServer{
		world:  NewWorld(WorldOptions{Width: opts.Width, Height: opts.Height, Seed: opts.Seed, TickMs: opts.TickMs}),
		tickMs: opts.TickMs, width: opts.Width, height: opts.Height,
		clients: map[*client]struct{}{}, nextID: 1,
	}
}

// World returns the simulation, for tests and tools.
func (s *GameServer) World() *World { return s.world }

func (s *GameServer) send(c *client, v any) {
	data, err := json.Marshal(v)
	if err != nil {
		return
	}
	data = append(data, '\n')
	c.wmu.Lock()
	defer c.wmu.Unlock()
	_ = c.conn.SetWriteDeadline(time.Now().Add(time.Second))
	if _, err := c.conn.Write(data); err != nil {
		_ = c.conn.Close()
	}
}

func errMsg(message string) map[string]any {
	return map[string]any{"type": "error", "message": message}
}

func validName(name string) bool {
	if len(name) < 1 || len(name) > 16 {
		return false
	}
	for i := 0; i < len(name); i++ {
		c := name[i]
		if !(c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c == '_' || c == '-') {
			return false
		}
	}
	return true
}

func (s *GameServer) handle(c *client, line []byte) {
	var raw any
	if err := json.Unmarshal(line, &raw); err != nil {
		s.send(c, errMsg("invalid JSON"))
		return
	}
	var msg map[string]any
	switch v := raw.(type) {
	case map[string]any:
		msg = v
	case []any:
		s.send(c, errMsg("unknown message type"))
		return
	default:
		s.send(c, errMsg("expected a JSON object"))
		return
	}
	switch msg["type"] {
	case "join":
		if c.joined {
			s.send(c, errMsg("already joined"))
			return
		}
		name, ok := msg["name"].(string)
		if !ok || !validName(name) {
			s.send(c, errMsg("name must be 1-16 characters: letters, digits, _ or -"))
			return
		}
		if err := s.world.Join(c.id, name, nil); err != nil {
			s.send(c, errMsg(err.Error()))
			return
		}
		c.joined = true
		s.send(c, map[string]any{"type": "welcome", "id": c.id, "tickMs": s.tickMs, "width": s.width, "height": s.height})
	case "input":
		if !c.joined {
			s.send(c, errMsg("join first"))
			return
		}
		if r := s.world.Input(c.id, msg); !r.Accepted {
			s.send(c, errMsg("input rejected: "+r.Reason))
		}
	default:
		s.send(c, errMsg("unknown message type"))
	}
}

// Tick advances the world once and sends every joined client a snapshot.
func (s *GameServer) Tick() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.world.Tick()
	for c := range s.clients {
		if !c.joined {
			continue
		}
		snap, err := s.world.Snapshot(c.id)
		if err != nil {
			continue
		}
		s.send(c, struct {
			Type string `json:"type"`
			Snapshot
		}{"snapshot", snap})
	}
}

// Start runs Tick every tickMs until Stop or Close.
func (s *GameServer) Start() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.stopCh != nil || s.closed {
		return
	}
	stop := make(chan struct{})
	s.stopCh = stop
	interval := time.Duration(s.tickMs * float64(time.Millisecond))
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		for {
			select {
			case <-stop:
				return
			case <-ticker.C:
				s.Tick()
			}
		}
	}()
}

// Stop halts the timer started by Start.
func (s *GameServer) Stop() {
	s.mu.Lock()
	stop := s.stopCh
	s.stopCh = nil
	s.mu.Unlock()
	if stop != nil {
		close(stop)
	}
}

// Listen binds 127.0.0.1:port (0 picks a free port) and returns the port.
func (s *GameServer) Listen(port int) (int, error) {
	ln, err := net.Listen("tcp", net.JoinHostPort("127.0.0.1", strconv.Itoa(port)))
	if err != nil {
		return 0, err
	}
	s.mu.Lock()
	if s.closed {
		s.mu.Unlock()
		_ = ln.Close()
		return 0, errors.New("server closed")
	}
	s.ln = ln
	s.wg.Add(1)
	s.mu.Unlock()
	go func() {
		defer s.wg.Done()
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			s.mu.Lock()
			if s.closed {
				s.mu.Unlock()
				_ = conn.Close()
				return
			}
			c := &client{conn: conn, id: fmt.Sprintf("p%d", s.nextID)}
			s.nextID++
			s.clients[c] = struct{}{}
			s.wg.Add(1)
			s.mu.Unlock()
			go s.serve(c)
		}
	}()
	return ln.Addr().(*net.TCPAddr).Port, nil
}

func (s *GameServer) serve(c *client) {
	defer s.wg.Done()
	defer func() {
		_ = c.conn.Close()
		s.mu.Lock()
		defer s.mu.Unlock()
		if _, ok := s.clients[c]; !ok {
			return
		}
		delete(s.clients, c)
		if c.joined {
			s.world.Leave(c.id)
		}
	}()
	var buf []byte
	chunk := make([]byte, 4096)
	for {
		n, err := c.conn.Read(chunk)
		if n > 0 {
			buf = append(buf, chunk[:n]...)
			s.mu.Lock()
			for {
				nl := bytes.IndexByte(buf, '\n')
				if nl < 0 {
					break
				}
				line := bytes.TrimSpace(buf[:nl])
				buf = buf[nl+1:]
				if len(line) > 0 {
					s.handle(c, line)
				}
			}
			s.mu.Unlock()
			if len(buf) > MaxLine {
				return
			}
		}
		if err != nil {
			return
		}
	}
}

// Close stops the timer, closes the listener and every connection, and waits
// for the server's goroutines.
func (s *GameServer) Close() error {
	s.Stop()
	s.mu.Lock()
	s.closed = true
	ln := s.ln
	conns := make([]net.Conn, 0, len(s.clients))
	for c := range s.clients {
		conns = append(conns, c.conn)
	}
	s.mu.Unlock()
	if ln != nil {
		_ = ln.Close()
	}
	for _, c := range conns {
		_ = c.Close()
	}
	s.wg.Wait()
	return nil
}
