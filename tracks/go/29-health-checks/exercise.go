package lesson

type Check struct {
	Name     string
	Fn       func() error
	Optional bool
}

type Result struct{ Status, Error string }

type Report struct {
	Status string
	Checks map[string]Result
}

func RunHealth(checks []Check) (Report, error) { panic("TODO: RunHealth") }

func HTTPStatus(r Report) int { panic("TODO: HTTPStatus") }

func Liveness() Report { panic("TODO: Liveness") }
