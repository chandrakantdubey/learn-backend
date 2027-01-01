package lesson

type Expect struct {
	Type  string
	Value any
	Path  string
}

type Case struct {
	ID, Input string
	Expect    Expect
}

type CaseResult struct {
	ID     string
	Pass   bool
	Output string
	Error  string
}

type Report struct {
	Total, Passed, Failed int
	PassRate              float64
	Results               []CaseResult
}

type Comparison struct{ Regressions, Fixes, Added, Removed []string }

func RunEvals(cases []Case, system func(string) (string, error)) Report { panic("TODO: RunEvals") }

func CompareRuns(baseline, current Report) Comparison { panic("TODO: CompareRuns") }

func Gate(current Report, baseline *Report, minPassRate float64, maxRegressions int) (bool, []string) {
	panic("TODO: Gate")
}
