package lesson

import (
	"strings"
	"testing"
)

type L = map[string]string

func must[T any](v T, err error) T {
	if err != nil {
		panic(err)
	}
	return v
}

func TestCounterAndLabels(t *testing.T) {
	r := NewRegistry()
	c := must(r.Counter("http_requests_total", "Requests served."))
	c.Inc(1, L{"method": "GET", "status": "200"})
	c.Inc(2, L{"status": "200", "method": "GET"})
	c.Inc(1, L{"method": "POST", "status": "500"})
	want := strings.Join([]string{
		"# HELP http_requests_total Requests served.",
		"# TYPE http_requests_total counter",
		`http_requests_total{method="GET",status="200"} 3`,
		`http_requests_total{method="POST",status="500"} 1`,
		"",
	}, "\n")
	if got := r.Render(); got != want {
		t.Fatalf("got:\n%s", got)
	}
}

func TestCounterRejectsNegative(t *testing.T) {
	c := must(NewRegistry().Counter("c", "h"))
	if err := c.Inc(-1, nil); err == nil {
		t.Fatal("negative inc must error")
	}
}

func TestGauge(t *testing.T) {
	r := NewRegistry()
	g := must(r.Gauge("queue_depth", "Jobs waiting."))
	g.Set(5, nil)
	g.Add(1, nil)
	g.Add(-2, nil)
	if !strings.Contains(r.Render(), "\nqueue_depth 4\n") {
		t.Fatalf("got:\n%s", r.Render())
	}
}

func TestUnlabelledAndFloatFormatting(t *testing.T) {
	r := NewRegistry()
	g := must(r.Gauge("temp", "t"))
	g.Set(2, nil)
	g.Set(0.5, L{"room": "a"})
	out := r.Render()
	if !strings.Contains(out, "temp 2\n") || !strings.Contains(out, `temp{room="a"} 0.5`+"\n") {
		t.Fatalf("got:\n%s", out)
	}
}

func TestHistogramIsCumulative(t *testing.T) {
	r := NewRegistry()
	h := must(r.Histogram("latency_seconds", "Request latency.", []float64{0.1, 0.5, 1}))
	h.Observe(0.05, nil)
	h.Observe(0.6, nil)
	want := strings.Join([]string{
		"# HELP latency_seconds Request latency.",
		"# TYPE latency_seconds histogram",
		`latency_seconds_bucket{le="0.1"} 1`,
		`latency_seconds_bucket{le="0.5"} 1`,
		`latency_seconds_bucket{le="1"} 2`,
		`latency_seconds_bucket{le="+Inf"} 2`,
		"latency_seconds_sum 0.65",
		"latency_seconds_count 2",
		"",
	}, "\n")
	if got := r.Render(); got != want {
		t.Fatalf("got:\n%s", got)
	}
}

func TestHistogramWithLabelsPutsLeLast(t *testing.T) {
	r := NewRegistry()
	h := must(r.Histogram("d", "h", []float64{1}))
	h.Observe(2, L{"route": "/a"})
	out := r.Render()
	for _, line := range []string{`d_bucket{route="/a",le="1"} 0`, `d_bucket{route="/a",le="+Inf"} 1`, `d_sum{route="/a"} 2`} {
		if !strings.Contains(out, line+"\n") {
			t.Fatalf("missing %q in:\n%s", line, out)
		}
	}
}

func TestLabelEscapingAndSorting(t *testing.T) {
	r := NewRegistry()
	c := must(r.Counter("b_total", "b"))
	must(r.Counter("a_total", "a"))
	c.Inc(1, L{"path": "say \"hi\"\\\n"})
	out := r.Render()
	if !strings.Contains(out, `b_total{path="say \"hi\"\\\n"} 1`) {
		t.Fatalf("escaping wrong:\n%s", out)
	}
	if strings.Index(out, "a_total") > strings.Index(out, "b_total") {
		t.Fatal("metrics must be sorted by name")
	}
}

func TestEmptyMetricAndDuplicates(t *testing.T) {
	r := NewRegistry()
	must(r.Counter("x_total", "x"))
	if got := r.Render(); got != "# HELP x_total x\n# TYPE x_total counter\n" {
		t.Fatalf("got %q", got)
	}
	if _, err := r.Gauge("x_total", "again"); err == nil {
		t.Fatal("duplicate must error")
	}
	if NewRegistry().Render() != "" {
		t.Fatal("empty registry renders nothing")
	}
}
