package lesson

import (
	"math"
	"math/rand/v2"
	"reflect"
	"testing"
)

func near(a, b float64) bool { return math.Abs(a-b) < 1e-9 }

func TestLittlesLawAndPoolSize(t *testing.T) {
	if !near(LittlesLaw(200, 0.05), 10) {
		t.Fatal("little's law")
	}
	cases := []struct {
		rps, spr, headroom float64
		want               int
	}{{200, 0.05, 0, 10}, {200, 0.05, 0.25, 13}, {30, 0.1, 0, 3}, {1, 0.001, 0, 1}}
	for _, c := range cases {
		if got := PoolSize(c.rps, c.spr, c.headroom); got != c.want {
			t.Fatalf("%v: got %d", c, got)
		}
	}
}

func TestMM1(t *testing.T) {
	r := MM1(50, 100)
	if !r.Stable || !near(r.Utilization, 0.5) || !near(r.AvgInSystem, 1) || !near(r.AvgTimeInSystem, 0.02) || !near(r.AvgWait, 0.01) {
		t.Fatalf("r=%+v", r)
	}
}

func TestLatencyExplodesNearSaturation(t *testing.T) {
	if !near(MM1(90, 100).AvgTimeInSystem/0.01, 10) || !near(MM1(99, 100).AvgTimeInSystem/0.01, 100) {
		t.Fatal("wrong growth")
	}
	if r := MM1(100, 100); r.Stable || r != (MM1Result{Utilization: 1}) {
		t.Fatalf("r=%+v", r)
	}
	if MM1(120, 100).Stable {
		t.Fatal("overloaded queue is unstable")
	}
}

func TestSimulateFIFO(t *testing.T) {
	waits, deps := SimulateQueue([]float64{0, 1, 2, 10}, []float64{5, 1, 1, 1})
	if !reflect.DeepEqual(waits, []float64{0, 4, 4, 0}) || !reflect.DeepEqual(deps, []float64{5, 6, 7, 11}) {
		t.Fatalf("waits=%v deps=%v", waits, deps)
	}
	w, d := SimulateQueue(nil, nil)
	if w == nil || d == nil {
		t.Fatal("results must be non-nil")
	}
}

func TestSimulationMatchesTheFormula(t *testing.T) {
	rng := rand.New(rand.NewPCG(12345, 67890))
	var arrivals, services []float64
	clock := 0.0
	for i := 0; i < 100000; i++ {
		clock += rng.ExpFloat64() / 50
		arrivals = append(arrivals, clock)
		services = append(services, rng.ExpFloat64()/100)
	}
	waits, _ := SimulateQueue(arrivals, services)
	sum := 0.0
	for _, w := range waits {
		sum += w
	}
	if avg := sum / float64(len(waits)); math.Abs(avg-0.01) > 0.002 {
		t.Fatalf("avg wait %v", avg)
	}
}
