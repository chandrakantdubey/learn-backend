package lesson

import (
	"reflect"
	"testing"
)

func TestNearestRank(t *testing.T) {
	v := make([]float64, 100)
	for i := range v {
		v[i] = float64(i + 1)
	}
	for _, c := range []struct{ p, want float64 }{{50, 50}, {95, 95}, {99, 99}, {100, 100}, {0, 1}} {
		if got, ok := Percentile(v, c.p); !ok || got != c.want {
			t.Fatalf("p%v: got %v", c.p, got)
		}
	}
	if _, ok := Percentile(nil, 50); ok {
		t.Fatal("empty must report false")
	}
	if got, _ := Percentile([]float64{7}, 99); got != 7 {
		t.Fatalf("got %v", got)
	}
	if got, _ := Percentile([]float64{1, 2, 3, 4}, 50); got != 2 {
		t.Fatalf("got %v", got)
	}
}

func TestHistogramWithinBucketError(t *testing.T) {
	h := NewHistogram(1.1)
	values := make([]float64, 1000)
	for i := range values {
		values[i] = float64(5 + i*2)
		h.Record(values[i])
	}
	if h.Count() != 1000 {
		t.Fatalf("count=%d", h.Count())
	}
	for _, p := range []float64{50, 90, 99} {
		exact, _ := Percentile(values, p)
		approx, ok := h.Percentile(p)
		if !ok || approx < exact || approx > exact*1.1+1e-9 {
			t.Fatalf("p%v: approx=%v exact=%v", p, approx, exact)
		}
	}
}

func TestBucketsAndTinyValues(t *testing.T) {
	h := NewHistogram(2)
	for _, v := range []float64{0.5, 1, 3, 4, 5} {
		h.Record(v)
	}
	if !reflect.DeepEqual(h.Buckets(), map[int]int{0: 2, 2: 2, 3: 1}) {
		t.Fatalf("buckets=%v", h.Buckets())
	}
	if got, _ := h.Percentile(100); got != 8 {
		t.Fatalf("got %v", got)
	}
	if _, ok := NewHistogram(1.1).Percentile(50); ok {
		t.Fatal("empty histogram must report false")
	}
}

func TestMergeBeatsAveraging(t *testing.T) {
	a, b := NewHistogram(2), NewHistogram(2)
	for i := 0; i < 99; i++ {
		a.Record(10)
	}
	b.Record(1000)
	p99, _ := a.Percentile(99)
	a.Merge(b)
	if got, _ := a.Percentile(99); a.Count() != 100 || got != p99 {
		t.Fatalf("count=%d p99=%v", a.Count(), got)
	}
	if got, _ := a.Percentile(100); got != 1024 {
		t.Fatalf("got %v", got)
	}
}

func TestCorrectOmission(t *testing.T) {
	cases := []struct{ in, want []float64 }{
		{[]float64{10, 10}, []float64{10, 10}},
		{[]float64{35}, []float64{35, 25, 15}},
		{[]float64{5, 40}, []float64{5, 40, 30, 20, 10}},
	}
	for _, c := range cases {
		if got := CorrectOmission(c.in, 10); !reflect.DeepEqual(got, c.want) {
			t.Fatalf("%v: got %v want %v", c.in, got, c.want)
		}
	}
}
