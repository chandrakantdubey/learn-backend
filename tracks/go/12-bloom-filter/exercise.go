package lesson

type Bloom struct {
	// add fields
}

func OptimalParams(n int, p float64) (bits, hashes int) { panic("TODO: OptimalParams") }

func NewBloom(bits, hashes int) *Bloom { panic("TODO: NewBloom") }

func (b *Bloom) Add(key string) { panic("TODO: Add") }

func (b *Bloom) Has(key string) bool { panic("TODO: Has") }

func (b *Bloom) BitsSet() int { panic("TODO: BitsSet") }
