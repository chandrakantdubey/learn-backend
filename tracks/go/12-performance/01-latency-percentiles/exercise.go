package lesson

type Histogram struct {
	// add fields
}

func Percentile(sorted []float64, p float64) (float64, bool) { panic("TODO: Percentile") }

func NewHistogram(base float64) *Histogram { panic("TODO: NewHistogram") }

func (h *Histogram) Record(v float64) { panic("TODO: Record") }

func (h *Histogram) Percentile(p float64) (float64, bool) { panic("TODO: Percentile") }

func (h *Histogram) Merge(other *Histogram) { panic("TODO: Merge") }

func (h *Histogram) Count() int { panic("TODO: Count") }

func (h *Histogram) Buckets() map[int]int { panic("TODO: Buckets") }

func CorrectOmission(samples []float64, interval float64) []float64 { panic("TODO: CorrectOmission") }
