package lesson

type Lamport struct {
	// add fields
}

func (l *Lamport) Tick() int              { panic("TODO: Tick") }
func (l *Lamport) Send() int              { panic("TODO: Send") }
func (l *Lamport) Receive(remote int) int { panic("TODO: Receive") }
func (l *Lamport) Time() int              { panic("TODO: Time") }

type Vector struct {
	// add fields
}

func NewVector(id string) *Vector { panic("TODO: NewVector") }

func (v *Vector) Tick() { panic("TODO: Tick") }

func (v *Vector) Send() map[string]int { panic("TODO: Send") }

func (v *Vector) Receive(remote map[string]int) { panic("TODO: Receive") }

func (v *Vector) Snapshot() map[string]int { panic("TODO: Snapshot") }

func CompareVectors(a, b map[string]int) string { panic("TODO: CompareVectors") }
