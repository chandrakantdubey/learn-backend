package lesson

// MaxDepth is the deepest nesting of parentheses and `not` the parser accepts.
const MaxDepth = 100

// FilterError is a syntax error. Line and Column are 1-based and counted in
// code points (runes). Offset is the 0-based rune index in the source.
type FilterError struct {
	Msg    string
	Line   int
	Column int
	Offset int
}

// Error returns "<Msg> at line <Line> column <Column>".
func (e *FilterError) Error() string {
	panic("TODO: FilterError.Error")
}

// Token is one lexical unit.
type Token struct {
	Type   string // "ident", "string", "number", "keyword", "op", "punct", "eof"
	Value  any    // string for most tokens, the decoded string for "string", float64 for "number", nil for "eof"
	Offset int
	Line   int
	Column int
}

// Node is a parsed filter expression. Which fields are used depends on Kind;
// see the README.
type Node struct {
	Kind    string // "or", "and", "not", "cmp", "in"
	Left    *Node
	Right   *Node
	Operand *Node
	Field   string
	Op      string
	Value   any
	Values  []any
}

// Tokenize splits src into tokens. The last token always has Type "eof".
// It returns a *FilterError on invalid input.
func Tokenize(src string) ([]Token, error) {
	panic("TODO: Tokenize")
}

// Parse parses src into a tree. It returns a *FilterError on invalid input.
func Parse(src string) (*Node, error) {
	panic("TODO: Parse")
}

// Evaluate reports whether record satisfies the filter.
func Evaluate(n *Node, record map[string]any) bool {
	panic("TODO: Evaluate")
}
