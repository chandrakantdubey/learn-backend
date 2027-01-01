package multiplayergame

import (
	"bufio"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net"
	"reflect"
	"strings"
	"sync"
	"testing"
	"time"
)

type M = map[string]any

func near(a, b float64) bool { return math.Abs(a-b) <= 1e-9 }

// ------------------------------------------------------------------ rng

// refMulberry32 is an independent formulation of mulberry32 on int32 values
// that wrap like JavaScript's `| 0` and Math.imul.
func refMulberry32(seed int32) func() float64 {
	a := seed
	return func() float64 {
		a = a + 0x6d2b79f5
		t := (a ^ int32(uint32(a)>>15)) * (1 | a)
		t = (t + (t^int32(uint32(t)>>7))*(61|t)) ^ t
		return float64(uint32(t^int32(uint32(t)>>14))) / 4294967296
	}
}

func TestRngIsMulberry32(t *testing.T) {
	defer guard(t)
	ref := refMulberry32(12345)
	rng := NewRng(12345)
	for i := 0; i < 1000; i++ {
		if got, want := rng.Next(), ref(); got != want {
			t.Fatalf("draw %d: got %v, want %v", i, got, want)
		}
	}
	// Known values produced by the JavaScript implementation.
	known := map[int][]float64{
		12345: {0.97972826776094735, 0.30675226449966431, 0.48420542152598500, 0.81793441250920296},
		1:     {0.62707394058816135, 0.0027357211802154779, 0.52744703995995224, 0.98105096747167408},
		-7:    {0.43306733411736786, 0.32539576734416187, 0.54426950030028820, 0.48018999374471605},
	}
	for seed, want := range known {
		r := NewRng(seed)
		for i, w := range want {
			if got := r.Next(); got != w {
				t.Fatalf("seed %d draw %d: got %.17g, want %.17g", seed, i, got, w)
			}
		}
	}
	a, b, c := NewRng(1), NewRng(1), NewRng(2)
	var as, bs, cs []float64
	for i := 0; i < 10; i++ {
		as, bs, cs = append(as, a.Next()), append(bs, b.Next()), append(cs, c.Next())
	}
	if !reflect.DeepEqual(as, bs) {
		t.Error("same seed must give the same sequence")
	}
	if reflect.DeepEqual(as, cs) {
		t.Error("different seeds must give different sequences")
	}
	for i := 0; i < 500; i++ {
		if n := NewRng(7).Int(10); n < 0 || n >= 10 {
			t.Fatalf("Int(10) = %d", n)
		}
	}
	r := NewRng(9)
	seen := map[int]bool{}
	for i := 0; i < 500; i++ {
		seen[r.Int(6)] = true
	}
	if len(seen) != 6 {
		t.Errorf("Int(6) produced %d distinct values, want 6", len(seen))
	}
}

// ------------------------------------------------------------------ helpers

func world() *World { return NewWorld(WorldOptions{Width: 1000, Height: 1000, Seed: 1, TickMs: 50}) }

func worldWith(o WorldOptions) *World { return NewWorld(o) }

func me(t *testing.T, w *World, id string) Self {
	t.Helper()
	return snap(t, w, id).You
}

func snap(t *testing.T, w *World, id string) Snapshot {
	t.Helper()
	s, err := w.Snapshot(id)
	if err != nil {
		t.Fatalf("Snapshot(%q): %v", id, err)
	}
	return s
}

func join(t *testing.T, w *World, id, name string, x, y float64) {
	t.Helper()
	if err := w.Join(id, name, &Point{x, y}); err != nil {
		t.Fatalf("Join(%q): %v", id, err)
	}
}

func ticks(w *World, n int) {
	for i := 0; i < n; i++ {
		w.Tick()
	}
}

func pos(t *testing.T, w *World, id string) [2]float64 {
	t.Helper()
	s := me(t, w, id)
	return [2]float64{s.X, s.Y}
}

func accepted(t *testing.T, w *World, id string, msg M) {
	t.Helper()
	if r := w.Input(id, msg); !r.Accepted {
		t.Fatalf("input %v rejected: %s", msg, r.Reason)
	}
}

func shoot(x, y float64) M { return M{"x": x, "y": y} }

// ------------------------------------------------------------------ world: joining and movement

func TestJoin(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "a", "ann", 100, 200)
	want := Self{ID: "a", Name: "ann", X: 100, Y: 200, HP: 100, Score: 0, Alive: true, AckSeq: 0}
	if got := me(t, w, "a"); got != want {
		t.Fatalf("got %+v, want %+v", got, want)
	}
	for i := 0; i < 30; i++ {
		id := fmt.Sprintf("r%d", i)
		if err := w.Join(id, id, nil); err != nil {
			t.Fatal(err)
		}
		s := me(t, w, id)
		if s.X < 50 || s.X >= 950 || s.Y < 50 || s.Y >= 950 || s.X != math.Floor(s.X) || s.Y != math.Floor(s.Y) {
			t.Fatalf("spawn %v,%v", s.X, s.Y)
		}
	}
	if err := w.Join("a", "again", nil); !errors.Is(err, ErrDuplicatePlayer) {
		t.Errorf("duplicate join: got %v, want ErrDuplicatePlayer", err)
	}
	if _, err := w.Snapshot("nobody"); !errors.Is(err, ErrUnknownPlayer) {
		t.Errorf("unknown snapshot: got %v, want ErrUnknownPlayer", err)
	}
}

func TestRandomSpawnsComeFromSeededRng(t *testing.T) {
	defer guard(t)
	rng := NewRng(5)
	w := worldWith(WorldOptions{Width: 1000, Height: 1000, Seed: 5})
	if err := w.Join("a", "a", nil); err != nil {
		t.Fatal(err)
	}
	want := [2]float64{float64(50 + rng.Int(900)), float64(50 + rng.Int(900))}
	if got := pos(t, w, "a"); got != want {
		t.Fatalf("got %v, want %v", got, want)
	}
}

func TestMovementIntentPersists(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "a", "a", 100, 100)
	if r := w.Input("a", M{"seq": 1, "dx": 1, "dy": 0}); r != (InputResult{Accepted: true}) {
		t.Fatalf("got %+v", r)
	}
	w.Tick()
	if got := pos(t, w, "a"); got != [2]float64{110, 100} {
		t.Fatalf("got %v", got)
	}
	ticks(w, 2)
	if x := me(t, w, "a").X; x != 130 {
		t.Fatalf("x = %v", x)
	}
	accepted(t, w, "a", M{"seq": 2, "dx": 0, "dy": -1})
	w.Tick()
	if got := pos(t, w, "a"); got != [2]float64{130, 90} {
		t.Fatalf("got %v", got)
	}
	accepted(t, w, "a", M{"seq": 3, "dx": 0, "dy": 0})
	w.Tick()
	if got := pos(t, w, "a"); got != [2]float64{130, 90} {
		t.Fatalf("got %v", got)
	}
	if me(t, w, "a").AckSeq != 3 {
		t.Errorf("ackSeq = %d", me(t, w, "a").AckSeq)
	}
	if snap(t, w, "a").Tick != 5 {
		t.Errorf("tick = %d", snap(t, w, "a").Tick)
	}
}

func TestSpeedScalesWithTickMs(t *testing.T) {
	defer guard(t)
	w := worldWith(WorldOptions{Width: 1000, Height: 1000, Seed: 1, TickMs: 100})
	join(t, w, "a", "a", 0, 0)
	accepted(t, w, "a", M{"seq": 1, "dx": 1, "dy": 0})
	w.Tick()
	if x := me(t, w, "a").X; x != 20 {
		t.Fatalf("x = %v, want 20", x)
	}
}

func TestAntiCheatVectors(t *testing.T) {
	defer guard(t)
	w := world()
	for _, id := range []string{"big", "diag", "half"} {
		join(t, w, id, id, 500, 500)
	}
	accepted(t, w, "big", M{"seq": 1, "dx": 50, "dy": 0})
	accepted(t, w, "diag", M{"seq": 1, "dx": 1, "dy": 1})
	accepted(t, w, "half", M{"seq": 1, "dx": 0.5, "dy": 0})
	w.Tick()
	if x := me(t, w, "big").X; x != 510 {
		t.Errorf("big x = %v, want 510", x)
	}
	d := me(t, w, "diag")
	if moved := math.Hypot(d.X-500, d.Y-500); !near(moved, 10) {
		t.Errorf("diagonal moved %v, want 10", moved)
	}
	if !near(d.X, 500+10/math.Sqrt2) {
		t.Errorf("diag x = %v", d.X)
	}
	if x := me(t, w, "half").X; x != 505 {
		t.Errorf("half x = %v, want 505", x)
	}
}

func TestPlayersCannotLeaveTheWorld(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "a", "a", 995, 5)
	accepted(t, w, "a", M{"seq": 1, "dx": 1, "dy": -1})
	ticks(w, 5)
	if got := pos(t, w, "a"); got != [2]float64{1000, 0} {
		t.Fatalf("got %v, want [1000 0]", got)
	}
}

func TestInputValidation(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "a", "a", 100, 100)
	if !w.Input("a", M{"seq": 5, "dx": 1, "dy": 0}).Accepted {
		t.Fatal("first input must be accepted")
	}
	bad := []M{
		{"seq": 5, "dx": 0, "dy": 1},
		{"seq": 4, "dx": 0, "dy": 1},
		{"seq": 1.5, "dx": 0, "dy": 1},
		{"seq": "9", "dx": 0, "dy": 1},
		{"dx": 0, "dy": 1},
		{"seq": 6, "dx": math.NaN(), "dy": 0},
		{"seq": 6, "dx": 0, "dy": math.Inf(1)},
		{"seq": 6, "dx": "1", "dy": 0},
		{"seq": 6, "dx": 1, "dy": 0, "shoot": shoot(0, 0)},
		{"seq": 6, "dx": 1, "dy": 0, "shoot": shoot(math.NaN(), 1)},
		{"seq": 6, "dx": 1, "dy": 0, "shoot": "up"},
		{"seq": 6, "dx": 1, "dy": 0, "shoot": M{"x": 1}},
		nil,
	}
	for _, msg := range bad {
		r := w.Input("a", msg)
		if r.Accepted || r.Reason == "" {
			t.Errorf("input %v: got %+v, want rejection with a reason", msg, r)
		}
	}
	if got := me(t, w, "a").AckSeq; got != 5 {
		t.Errorf("rejected inputs changed ackSeq to %d", got)
	}
	w.Tick()
	if x := me(t, w, "a").X; x != 110 {
		t.Errorf("the earlier accepted intent should still apply: x = %v", x)
	}
	if w.Input("ghost", M{"seq": 1, "dx": 0, "dy": 0}).Accepted {
		t.Error("unknown player must be rejected")
	}
	if !w.Input("a", M{"seq": 6}).Accepted {
		t.Error("missing dx/dy mean no movement")
	}
	w.Tick()
	if x := me(t, w, "a").X; x != 110 {
		t.Errorf("x = %v, want 110", x)
	}
}

// ------------------------------------------------------------------ world: shooting

func TestBulletTravelsTwentyFivePerTick(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "a", "a", 100, 100)
	accepted(t, w, "a", M{"seq": 1, "dx": 0, "dy": 0, "shoot": shoot(3, 0)})
	w.Tick()
	bullets := snap(t, w, "a").Bullets
	if len(bullets) != 1 || bullets[0].Owner != "a" || bullets[0].X != 125 || bullets[0].Y != 100 {
		t.Fatalf("got %+v", bullets)
	}
	w.Tick()
	bullets = snap(t, w, "a").Bullets
	if len(bullets) != 1 || bullets[0].X != 150 {
		t.Fatalf("got %+v", bullets)
	}
}

func TestAimIsNormalized(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "a", "a", 100, 100)
	accepted(t, w, "a", M{"seq": 1, "shoot": shoot(1, 1)})
	w.Tick()
	b := snap(t, w, "a").Bullets[0]
	if d := math.Hypot(b.X-100, b.Y-100); !near(d, 25) {
		t.Fatalf("travelled %v, want 25", d)
	}
}

func TestShotFiresOnceAndCooldownBlocksRapidFire(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "a", "a", 100, 500)
	count := func() int { return len(snap(t, w, "a").Bullets) }
	accepted(t, w, "a", M{"seq": 1, "shoot": shoot(1, 0)})
	ticks(w, 2)
	if count() != 1 {
		t.Fatalf("one shot per input: got %d bullets", count())
	}
	seq := 2
	for tick := 3; tick <= 5; tick++ {
		accepted(t, w, "a", M{"seq": seq, "shoot": shoot(1, 0)})
		seq++
		w.Tick()
	}
	if count() != 1 {
		t.Fatalf("ticks 3-5 are inside the cooldown that began on tick 1: got %d bullets", count())
	}
	accepted(t, w, "a", M{"seq": seq, "shoot": shoot(1, 0)})
	w.Tick() // tick 6: 6 - 1 >= 5
	if count() != 2 {
		t.Fatalf("got %d bullets, want 2", count())
	}
}

func TestBulletsExpire(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "a", "a", 900, 500)
	accepted(t, w, "a", M{"seq": 1, "shoot": shoot(1, 0)})
	ticks(w, 4)
	if n := len(snap(t, w, "a").Bullets); n != 1 {
		t.Fatalf("got %d bullets before the edge", n)
	}
	w.Tick()
	if n := len(snap(t, w, "a").Bullets); n != 0 {
		t.Fatalf("bullet should have left the world at x > 1000, got %d", n)
	}

	big := worldWith(WorldOptions{Width: 5000, Height: 5000, Seed: 1})
	join(t, big, "a", "a", 100, 100)
	accepted(t, big, "a", M{"seq": 1, "shoot": shoot(1, 0)})
	ticks(big, 39)
	if n := len(big.State().Bullets); n != 1 {
		t.Fatalf("alive after 39 ticks: got %d", n)
	}
	big.Tick()
	if n := len(big.State().Bullets); n != 0 {
		t.Fatalf("gone after 40 ticks: got %d", n)
	}
}

func TestAbsentShootersDoNotFire(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "a", "a", 100, 100)
	accepted(t, w, "a", M{"seq": 1, "shoot": shoot(1, 0)})
	w.Leave("a")
	w.Tick()
	if n := len(w.State().Bullets); n != 0 {
		t.Fatalf("got %d bullets", n)
	}
}

// ------------------------------------------------------------------ world: hits, death, respawn

func duel(t *testing.T) *World {
	w := world()
	join(t, w, "shooter", "shooter", 100, 100)
	join(t, w, "target", "target", 160, 100)
	return w
}

func hpOf(t *testing.T, w *World, id string) int {
	t.Helper()
	for _, p := range snap(t, w, "shooter").Players {
		if p.ID == id {
			return p.HP
		}
	}
	return -1
}

func TestSegmentHitNoTunnelling(t *testing.T) {
	defer guard(t)
	w := duel(t)
	accepted(t, w, "shooter", M{"seq": 1, "shoot": shoot(1, 0)})
	w.Tick() // bullet 100 -> 125
	if hp := hpOf(t, w, "target"); hp != 100 {
		t.Fatalf("hp = %d, want 100", hp)
	}
	w.Tick() // 125 -> 150, closest approach to x=160 is 10 away
	if hp := hpOf(t, w, "target"); hp != 75 {
		t.Fatalf("hp = %d, want 75", hp)
	}
	if n := len(snap(t, w, "shooter").Bullets); n != 0 {
		t.Fatalf("the bullet should be consumed, %d left", n)
	}

	tunnel := world()
	join(t, tunnel, "s", "s", 100, 100)
	join(t, tunnel, "t", "t", 137, 100)
	accepted(t, tunnel, "s", M{"seq": 1, "shoot": shoot(1, 0)})
	tunnel.Tick() // 100 -> 125: 12 away from 137
	if hp := snap(t, tunnel, "s").Players[0].HP; hp != 75 {
		t.Fatalf("the first segment already passes within 15 of x=137: hp = %d", hp)
	}
}

func TestNearMissesAndOwnBullets(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "s", "s", 100, 100)
	join(t, w, "t", "t", 200, 140)
	accepted(t, w, "s", M{"seq": 1, "shoot": shoot(1, 0)})
	ticks(w, 12)
	if hp := snap(t, w, "s").Players[0].HP; hp != 100 {
		t.Errorf("near miss hit: hp = %d", hp)
	}
	if hp := me(t, w, "s").HP; hp != 100 {
		t.Errorf("own bullet hit: hp = %d", hp)
	}
}

func TestOnlyNearestPlayerAlongPathIsHit(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "s", "s", 100, 100)
	join(t, w, "far", "far", 150, 100)
	join(t, w, "close", "close", 130, 100)
	accepted(t, w, "s", M{"seq": 1, "shoot": shoot(1, 0)})
	ticks(w, 2)
	got := map[string]int{}
	for _, p := range snap(t, w, "s").Players {
		got[p.ID] = p.HP
	}
	if !reflect.DeepEqual(got, map[string]int{"far": 100, "close": 75}) {
		t.Fatalf("got %v", got)
	}
}

// fight shoots every tick; the 5 tick cooldown spaces the bullets.
func fight(t *testing.T, w *World, shots int) {
	seq := 1
	for tick := 0; tick < shots*5+6; tick++ {
		accepted(t, w, "shooter", M{"seq": seq, "shoot": shoot(1, 0)})
		seq++
		w.Tick()
	}
}

func findPlayer(t *testing.T, s Snapshot, id string) PublicPlayer {
	t.Helper()
	for _, p := range s.Players {
		if p.ID == id {
			return p
		}
	}
	t.Fatalf("player %q not in snapshot", id)
	return PublicPlayer{}
}

func TestFourHitsKill(t *testing.T) {
	defer guard(t)
	w := duel(t)
	fight(t, w, 4)
	target := findPlayer(t, snap(t, w, "shooter"), "target")
	if target.HP != 0 || target.Alive {
		t.Fatalf("target = %+v", target)
	}
	if me(t, w, "shooter").Score != 1 {
		t.Errorf("score = %d", me(t, w, "shooter").Score)
	}
	if name := snap(t, w, "shooter").Leaderboard[0].Name; name != "shooter" {
		t.Errorf("leader = %q", name)
	}
	if me(t, w, "target").Score != 0 {
		t.Errorf("victim score = %d", me(t, w, "target").Score)
	}
}

func TestDeadPlayersDoNotActAndRespawn(t *testing.T) {
	defer guard(t)
	w := duel(t)
	fight(t, w, 4)
	accepted(t, w, "target", M{"seq": 1, "dx": 1, "dy": 0, "shoot": shoot(-1, 0)})
	before := pos(t, w, "target")
	w.Tick()
	if got := pos(t, w, "target"); got != before {
		t.Errorf("dead player moved from %v to %v", before, got)
	}
	for _, b := range w.State().Bullets {
		if b.Owner == "target" {
			t.Error("dead player fired")
		}
	}
	if me(t, w, "target").Alive {
		t.Error("target should still be dead")
	}
	ticks(w, 50)
	back := me(t, w, "target")
	if !back.Alive || back.HP != 100 {
		t.Fatalf("after respawn: %+v", back)
	}
}

func TestRespawnTiming(t *testing.T) {
	defer guard(t)
	w := worldWith(WorldOptions{Width: 1000, Height: 1000, Seed: 3})
	join(t, w, "s", "s", 100, 100)
	join(t, w, "t", "t", 160, 100)
	seq := 1
	dead := false
	for i := 0; i < 80 && !dead; i++ {
		accepted(t, w, "s", M{"seq": seq, "shoot": shoot(1, 0)})
		seq++
		w.Tick()
		dead = !me(t, w, "t").Alive
	}
	if !dead {
		t.Fatal("target never died")
	}
	for i := 0; i < RespawnTicks-1; i++ {
		w.Tick()
		if me(t, w, "t").Alive {
			t.Fatalf("alive again at +%d", i+1)
		}
	}
	w.Tick()
	s := me(t, w, "t")
	if !s.Alive || s.X < 50 || s.X >= 950 || s.Y < 50 || s.Y >= 950 {
		t.Fatalf("respawned as %+v", s)
	}
}

func TestLeaderboardOrderAndLimit(t *testing.T) {
	defer guard(t)
	w := world()
	for i, name := range []string{"zed", "amy", "bob", "cat", "dan", "eve", "fay"} {
		join(t, w, fmt.Sprintf("p%d", i), name, float64(100+i*100), 900)
	}
	board := snap(t, w, "p0").Leaderboard
	var names []string
	for _, e := range board {
		names = append(names, e.Name)
	}
	if !reflect.DeepEqual(names, []string{"amy", "bob", "cat", "dan", "eve"}) {
		t.Fatalf("got %v", names)
	}
}

// ------------------------------------------------------------------ world: interest management

func ids(players []PublicPlayer) []string {
	out := []string{}
	for _, p := range players {
		out = append(out, p.ID)
	}
	return out
}

func TestSnapshotsOnlyContainEntitiesInViewRadius(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "me", "me", 500, 500)
	join(t, w, "close", "close", 799, 500)     // 299 away
	join(t, w, "edge", "edge", 800, 500)       // exactly 300 away: visible
	join(t, w, "far", "far", 801, 500)         // 301 away
	join(t, w, "diag", "diag", 700, 700)       // 282.8 away
	join(t, w, "diagfar", "diagfar", 715, 715) // 304 away: Euclidean, not per axis
	if got := ids(snap(t, w, "me").Players); !reflect.DeepEqual(got, []string{"close", "edge", "diag"}) {
		t.Errorf("me sees %v", got)
	}
	if got := ids(snap(t, w, "far").Players); !reflect.DeepEqual(got, []string{"close", "edge", "diag", "diagfar"}) {
		t.Errorf("far sees %v", got)
	}
}

func TestBulletsOutsideViewRadiusAreHidden(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "a", "a", 100, 500)
	join(t, w, "b", "b", 100, 100)
	accepted(t, w, "a", M{"seq": 1, "shoot": shoot(1, 0)})
	w.Tick()
	if n := len(snap(t, w, "a").Bullets); n != 1 {
		t.Errorf("a sees %d bullets", n)
	}
	if n := len(snap(t, w, "b").Bullets); n != 0 {
		t.Errorf("b is 400 units away from the bullet but sees %d", n)
	}
	for _, p := range snap(t, w, "a").Players {
		if p.ID == "a" {
			t.Error("the viewer must not be in players")
		}
	}
}

func TestFarPlayersAreAbsent(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "a", "a", 100, 100)
	join(t, w, "b", "b", 900, 900)
	data, err := json.Marshal(snap(t, w, "a"))
	if err != nil {
		t.Fatal(err)
	}
	text := string(data)
	if strings.Contains(text, `"id":"b"`) {
		t.Errorf("snapshot leaks b: %s", text)
	}
	if !strings.Contains(text, `"name":"b"`) {
		t.Errorf("the leaderboard (public information) should mention b: %s", text)
	}
	if !strings.Contains(text, `"players":[]`) || !strings.Contains(text, `"bullets":[]`) {
		t.Errorf("empty lists must encode as []: %s", text)
	}
}

// ------------------------------------------------------------------ world: determinism

func scripted(t *testing.T, seed int) *World {
	w := worldWith(WorldOptions{Width: 1000, Height: 1000, Seed: seed})
	script := NewRng(999)
	for i := 0; i < 5; i++ {
		id := fmt.Sprintf("p%d", i)
		if err := w.Join(id, id, nil); err != nil {
			t.Fatal(err)
		}
	}
	seqs := map[string]int{}
	for tick := 0; tick < 300; tick++ {
		for i := 0; i < 5; i++ {
			if script.Next() < 0.4 {
				continue
			}
			id := fmt.Sprintf("p%d", i)
			seqs[id]++
			msg := M{"seq": seqs[id], "dx": script.Next()*2 - 1, "dy": script.Next()*2 - 1}
			if script.Next() < 0.3 {
				msg["shoot"] = shoot(script.Next()-0.5, script.Next()-0.5)
			}
			w.Input(id, msg)
		}
		w.Tick()
	}
	return w
}

func TestDeterminism(t *testing.T) {
	defer guard(t)
	if !reflect.DeepEqual(scripted(t, 42).State(), scripted(t, 42).State()) {
		t.Error("the same seed and inputs must produce the same world")
	}
	if reflect.DeepEqual(scripted(t, 42).State(), scripted(t, 43).State()) {
		t.Error("different seeds must produce different worlds")
	}
}

func TestSimulationDoesSomething(t *testing.T) {
	defer guard(t)
	st := scripted(t, 42).State()
	if st.Tick != 300 {
		t.Fatalf("tick = %d", st.Tick)
	}
	hit := false
	for _, p := range st.Players {
		if p.Score > 0 || p.HP < 100 {
			hit = true
		}
	}
	if !hit {
		t.Error("someone should have been hit")
	}
	if _, err := json.Marshal(st); err != nil {
		t.Errorf("State must be JSON-able: %v", err)
	}
}

func TestLeavingPlayersStopButBulletsKeepFlying(t *testing.T) {
	defer guard(t)
	w := world()
	join(t, w, "a", "a", 100, 500)
	join(t, w, "b", "b", 100, 450)
	accepted(t, w, "a", M{"seq": 1, "shoot": shoot(1, 0)})
	w.Tick()
	w.Leave("a")
	w.Tick()
	if n := len(snap(t, w, "b").Bullets); n != 1 {
		t.Errorf("b sees %d bullets, want 1", n)
	}
	if _, err := w.Snapshot("a"); err == nil {
		t.Error("a has left")
	}
}

// ------------------------------------------------------------------ TCP server

type testClient struct {
	t      *testing.T
	conn   net.Conn
	mu     sync.Mutex
	msgs   []M
	closed bool
	id     string
}

func startServer(t *testing.T, opts ServerOptions) (*GameServer, int) {
	t.Helper()
	if opts.TickMs == 0 {
		opts.TickMs = 50
	}
	if opts.Seed == 0 {
		opts.Seed = 1
	}
	server := NewGameServer(opts)
	t.Cleanup(func() { server.Close() })
	port, err := server.Listen(0)
	if err != nil {
		t.Fatal(err)
	}
	return server, port
}

func connect(t *testing.T, port int) *testClient {
	t.Helper()
	conn, err := net.DialTimeout("tcp", fmt.Sprintf("127.0.0.1:%d", port), 2*time.Second)
	if err != nil {
		t.Fatal(err)
	}
	c := &testClient{t: t, conn: conn}
	t.Cleanup(func() { conn.Close() })
	go func() {
		r := bufio.NewReader(conn)
		for {
			line, err := r.ReadBytes('\n')
			if len(line) > 0 {
				var m M
				if json.Unmarshal(line, &m) == nil {
					c.mu.Lock()
					c.msgs = append(c.msgs, m)
					c.mu.Unlock()
				}
			}
			if err != nil {
				c.mu.Lock()
				c.closed = true
				c.mu.Unlock()
				return
			}
		}
	}()
	return c
}

func (c *testClient) write(s string) {
	c.t.Helper()
	c.conn.SetWriteDeadline(time.Now().Add(2 * time.Second))
	c.conn.Write([]byte(s)) // errors are expected when the server hangs up
}

func (c *testClient) send(v any) {
	c.t.Helper()
	data, err := json.Marshal(v)
	if err != nil {
		c.t.Fatal(err)
	}
	c.write(string(data) + "\n")
}

func (c *testClient) find(pred func(M) bool) (M, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	for _, m := range c.msgs {
		if pred(m) {
			return m, true
		}
	}
	return nil, false
}

func (c *testClient) count() int {
	c.mu.Lock()
	defer c.mu.Unlock()
	return len(c.msgs)
}

func (c *testClient) isClosed() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.closed
}

func (c *testClient) until(pred func(M) bool) M {
	c.t.Helper()
	deadline := time.Now().Add(1500 * time.Millisecond)
	for time.Now().Before(deadline) {
		if m, ok := c.find(pred); ok {
			return m
		}
		time.Sleep(5 * time.Millisecond)
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t.Fatalf("timeout; got %v", c.msgs)
	return nil
}

func ofType(typ string) func(M) bool { return func(m M) bool { return m["type"] == typ } }

func errorMatching(re string) func(M) bool {
	return func(m M) bool {
		msg, _ := m["message"].(string)
		return m["type"] == "error" && strings.Contains(strings.ToLower(msg), strings.ToLower(re))
	}
}

func snapshotAt(tick float64) func(M) bool {
	return func(m M) bool { return m["type"] == "snapshot" && m["tick"] == tick }
}

func joined(t *testing.T, port int, name string) *testClient {
	t.Helper()
	c := connect(t, port)
	c.send(M{"type": "join", "name": name})
	w := c.until(ofType("welcome"))
	c.id, _ = w["id"].(string)
	return c
}

func get(m M, path ...string) any {
	var cur any = m
	for _, k := range path {
		mm, ok := cur.(map[string]any)
		if !ok {
			return nil
		}
		cur = mm[k]
	}
	return cur
}

func TestServerWelcome(t *testing.T) {
	defer guard(t)
	_, port := startServer(t, ServerOptions{Width: 800, Height: 600})
	a := joined(t, port, "ann")
	b := joined(t, port, "bob")
	welcome, _ := a.find(ofType("welcome"))
	want := M{"type": "welcome", "id": "p1", "tickMs": 50.0, "width": 800.0, "height": 600.0}
	if !reflect.DeepEqual(welcome, want) {
		t.Fatalf("got %v, want %v", welcome, want)
	}
	if b.id != "p2" {
		t.Errorf("second id = %q", b.id)
	}
}

func TestServerSnapshotsEveryTick(t *testing.T) {
	defer guard(t)
	server, port := startServer(t, ServerOptions{})
	a := joined(t, port, "ann")
	start := snap(t, server.World(), a.id).You
	a.send(M{"type": "input", "seq": 1, "dx": 1, "dy": 0})
	time.Sleep(50 * time.Millisecond)
	server.Tick()
	s := a.until(ofType("snapshot"))
	if s["tick"] != 1.0 {
		t.Errorf("tick = %v", s["tick"])
	}
	if get(s, "you", "ackSeq") != 1.0 {
		t.Errorf("ackSeq = %v", get(s, "you", "ackSeq"))
	}
	if want := math.Min(1000, start.X+10); get(s, "you", "x") != want {
		t.Errorf("x = %v, want %v", get(s, "you", "x"), want)
	}
	server.Tick()
	a.until(snapshotAt(2))
}

func TestServerInterestManagementOverTheWire(t *testing.T) {
	defer guard(t)
	server, port := startServer(t, ServerOptions{})
	a := joined(t, port, "ann")
	b := joined(t, port, "bob")
	w := server.World()
	w.Leave(a.id)
	w.Leave(b.id)
	join(t, w, a.id, "ann", 100, 100)
	join(t, w, b.id, "bob", 200, 100)
	server.Tick()
	seenByA := a.until(ofType("snapshot"))
	players, _ := seenByA["players"].([]any)
	if len(players) != 1 || get(players[0].(M), "name") != "bob" {
		t.Fatalf("a sees %v", players)
	}
	w.Leave(b.id)
	join(t, w, b.id, "bob", 900, 900)
	server.Tick()
	later := a.until(snapshotAt(2))
	if players, _ := later["players"].([]any); len(players) != 0 {
		t.Fatalf("a sees %v", players)
	}
}

func TestServerDisconnectRemovesPlayer(t *testing.T) {
	defer guard(t)
	server, port := startServer(t, ServerOptions{})
	a := joined(t, port, "ann")
	a.conn.Close()
	deadline := time.Now().Add(2 * time.Second)
	for {
		if _, err := server.World().Snapshot(a.id); err != nil {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the player is still in the world")
		}
		time.Sleep(5 * time.Millisecond)
	}
	server.Tick()
}

func TestServerShootingOverTheWire(t *testing.T) {
	defer guard(t)
	server, port := startServer(t, ServerOptions{})
	a := joined(t, port, "ann")
	b := joined(t, port, "bob")
	w := server.World()
	w.Leave(a.id)
	w.Leave(b.id)
	join(t, w, a.id, "ann", 100, 500)
	join(t, w, b.id, "bob", 160, 500)
	a.send(M{"type": "input", "seq": 1, "shoot": M{"x": 1, "y": 0}})
	time.Sleep(50 * time.Millisecond)
	server.Tick()
	server.Tick()
	s := b.until(snapshotAt(2))
	if get(s, "you", "hp") != 75.0 {
		t.Fatalf("hp = %v", get(s, "you", "hp"))
	}
}

func TestServerProtocolErrors(t *testing.T) {
	defer guard(t)
	server, port := startServer(t, ServerOptions{})
	c := connect(t, port)
	c.write("this is not json\n")
	c.until(errorMatching("JSON"))
	c.send(M{"type": "input", "seq": 1, "dx": 1, "dy": 0})
	c.until(errorMatching("join"))
	c.send(M{"type": "dance"})
	c.until(errorMatching("unknown"))
	c.send(M{"type": "join", "name": "bad name!"})
	c.until(errorMatching("name"))
	c.send(M{"type": "join", "name": strings.Repeat("x", 17)})
	c.write("null\n")
	c.send(M{"type": "join", "name": "ok_name-1"})
	c.until(ofType("welcome"))
	c.send(M{"type": "join", "name": "again"})
	c.until(errorMatching("already"))
	c.send(M{"type": "input", "seq": 1, "dx": "fast", "dy": 0})
	c.until(errorMatching("rejected"))
	c.send(M{"type": "input", "seq": 1, "dx": 1, "dy": 0})
	time.Sleep(50 * time.Millisecond)
	server.Tick()
	s := c.until(ofType("snapshot"))
	if get(s, "you", "ackSeq") != 1.0 {
		t.Fatalf("ackSeq = %v", get(s, "you", "ackSeq"))
	}
}

func TestServerSplitAndCoalescedLines(t *testing.T) {
	defer guard(t)
	server, port := startServer(t, ServerOptions{})
	c := connect(t, port)
	data, _ := json.Marshal(M{"type": "join", "name": "ann"})
	line0 := string(data) + "\n"
	c.write(line0[:7])
	time.Sleep(20 * time.Millisecond)
	c.write(line0[7:])
	c.until(ofType("welcome"))
	var batch strings.Builder
	for seq := 1; seq <= 3; seq++ {
		line, _ := json.Marshal(M{"type": "input", "seq": seq, "dx": 0, "dy": 0})
		batch.Write(line)
		batch.WriteByte('\n')
	}
	c.write(batch.String())
	time.Sleep(50 * time.Millisecond)
	server.Tick()
	s := c.until(ofType("snapshot"))
	if get(s, "you", "ackSeq") != 3.0 {
		t.Fatalf("ackSeq = %v, want 3", get(s, "you", "ackSeq"))
	}
}

func TestServerOversizedLineClosesConnection(t *testing.T) {
	defer guard(t)
	_, port := startServer(t, ServerOptions{})
	c := connect(t, port)
	c.write(strings.Repeat("x", 10_000))
	for i := 0; i < 200 && !c.isClosed(); i++ {
		time.Sleep(10 * time.Millisecond)
	}
	if !c.isClosed() {
		t.Fatal("the connection should have been closed")
	}
}

func TestServerUnjoinedConnectionsGetNoSnapshots(t *testing.T) {
	defer guard(t)
	server, port := startServer(t, ServerOptions{})
	lurker := connect(t, port)
	a := joined(t, port, "ann")
	server.Tick()
	a.until(ofType("snapshot"))
	time.Sleep(50 * time.Millisecond)
	if n := lurker.count(); n != 0 {
		t.Fatalf("lurker received %d messages", n)
	}
}

func TestServerStartAndStop(t *testing.T) {
	defer guard(t)
	server, port := startServer(t, ServerOptions{TickMs: 20})
	a := joined(t, port, "ann")
	server.Start()
	a.until(func(m M) bool { tick, _ := m["tick"].(float64); return m["type"] == "snapshot" && tick >= 3 })
	server.Stop()
	time.Sleep(60 * time.Millisecond)
	count := a.count()
	time.Sleep(100 * time.Millisecond)
	if a.count() != count {
		t.Fatalf("messages kept arriving after Stop: %d -> %d", count, a.count())
	}
}
