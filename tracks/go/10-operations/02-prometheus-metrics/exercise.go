package lesson

type Registry struct{}
type Counter struct{}
type Gauge struct{}
type Histogram struct{}

func NewRegistry() *Registry { panic("TODO: NewRegistry") }

func (r *Registry) Counter(name, help string) (*Counter, error) { panic("TODO: Counter") }

func (r *Registry) Gauge(name, help string) (*Gauge, error) { panic("TODO: Gauge") }

func (r *Registry) Histogram(name, help string, buckets []float64) (*Histogram, error) {
	panic("TODO: Histogram")
}

func (r *Registry) Render() string { panic("TODO: Render") }

func (c *Counter) Inc(amount float64, labels map[string]string) error { panic("TODO: Inc") }

func (g *Gauge) Set(v float64, labels map[string]string) { panic("TODO: Set") }

func (g *Gauge) Add(delta float64, labels map[string]string) { panic("TODO: Add") }

func (h *Histogram) Observe(v float64, labels map[string]string) { panic("TODO: Observe") }
