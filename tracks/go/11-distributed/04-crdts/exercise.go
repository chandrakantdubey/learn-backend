package lesson

type GCounter struct{}
type PNCounter struct{}
type LWWRegister[T any] struct{}
type ORSet struct{}

func NewGCounter(id string) *GCounter                 { panic("TODO: NewGCounter") }
func (g *GCounter) Increment(n uint64)                { panic("TODO: Increment") }
func (g *GCounter) Value() uint64                     { panic("TODO: Value") }
func (g *GCounter) State() map[string]uint64          { panic("TODO: State") }
func (g *GCounter) Merge(other *GCounter)             { panic("TODO: Merge") }
func NewPNCounter(id string) *PNCounter               { panic("TODO: NewPNCounter") }
func (p *PNCounter) Increment(n uint64)               { panic("TODO: Increment") }
func (p *PNCounter) Decrement(n uint64)               { panic("TODO: Decrement") }
func (p *PNCounter) Value() int64                     { panic("TODO: Value") }
func (p *PNCounter) Merge(other *PNCounter)           { panic("TODO: Merge") }
func (r *LWWRegister[T]) Set(v T)                     { panic("TODO: Set") }
func (r *LWWRegister[T]) Get() (T, bool)              { panic("TODO: Get") }
func (r *LWWRegister[T]) Merge(other *LWWRegister[T]) { panic("TODO: Merge") }
func NewORSet(id string) *ORSet                       { panic("TODO: NewORSet") }
func (s *ORSet) Add(item string)                      { panic("TODO: Add") }
func (s *ORSet) Remove(item string)                   { panic("TODO: Remove") }
func (s *ORSet) Has(item string) bool                 { panic("TODO: Has") }
func (s *ORSet) Values() []string                     { panic("TODO: Values") }
func (s *ORSet) Merge(other *ORSet)                   { panic("TODO: Merge") }

func NewLWWRegister[T any](id string, now func() int64) *LWWRegister[T] {
	panic("TODO: NewLWWRegister")
}
