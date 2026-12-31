package lesson

type Ring struct {
	// add fields
}

func NewRing(vnodes int) *Ring { panic("TODO: NewRing") }

func (r *Ring) AddNode(name string) { panic("TODO: AddNode") }

func (r *Ring) RemoveNode(name string) { panic("TODO: RemoveNode") }

func (r *Ring) GetNode(key string) (string, bool) { panic("TODO: GetNode") }

func (r *Ring) GetNodes(key string, n int) []string { panic("TODO: GetNodes") }

func (r *Ring) Nodes() []string { panic("TODO: Nodes") }
