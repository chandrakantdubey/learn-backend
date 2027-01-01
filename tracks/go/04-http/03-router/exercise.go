package lesson

type Result struct {
	Status  int
	Handler string
	Params  map[string]string
	Allow   []string
}

type Router struct {
	// add fields
}

func NewRouter() *Router {
	panic("TODO: NewRouter")
}

func (r *Router) Add(method, pattern, handler string) {
	panic("TODO: Add")
}

func (r *Router) Resolve(method, path string) Result {
	panic("TODO: Resolve")
}
