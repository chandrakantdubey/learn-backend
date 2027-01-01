package lesson

// PatternError reports invalid pattern syntax. Pos is the index, counted in
// characters (runes), of the offending character.
type PatternError struct {
	Msg string
	Pos int
}

func (e *PatternError) Error() string {
	panic("TODO: PatternError.Error")
}

// Finding is one risky construct found by Analyze.
type Finding struct {
	Kind     string // "nested-quantifier", "overlapping-alternation" or "adjacent-overlap"
	Position int    // index in characters of the quantifier the finding points at
	Reason   string
}

// Analyze parses pattern and returns its risky constructs sorted by position,
// then kind. It returns a *PatternError for invalid syntax.
func Analyze(pattern string) ([]Finding, error) {
	panic("TODO: Analyze")
}

// Result is the outcome of Validate. Reason is "" on success, otherwise
// "too-long", "unsafe-pattern" or "no-match".
type Result struct {
	OK     bool
	Reason string
}

// Validate checks text against pattern with the regexp package, after the
// length and pattern checks described in the README. maxLength must be >= 1.
func Validate(pattern, text string, maxLength int) (Result, error) {
	panic("TODO: Validate")
}

// Rewrites maps each id from the README table to a safe equivalent pattern.
func Rewrites() map[string]string {
	panic("TODO: Rewrites")
}
