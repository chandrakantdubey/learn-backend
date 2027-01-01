package lesson

// PatternError reports invalid pattern syntax. Pos is the index, counted in
// characters (runes), of the offending character in the pattern.
type PatternError struct {
	Msg string
	Pos int
}

func (e *PatternError) Error() string {
	panic("TODO: PatternError.Error")
}

// Matcher is a compiled pattern.
type Matcher struct {
	// add fields
}

// Compile parses and compiles pattern. It returns a *PatternError on invalid syntax.
func Compile(pattern string) (*Matcher, error) {
	panic("TODO: Compile")
}

// MatchString reports whether the pattern matches anywhere in text.
func (m *Matcher) MatchString(text string) bool {
	panic("TODO: MatchString")
}
