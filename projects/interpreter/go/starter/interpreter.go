// Package interpreter implements Tiny: a scanner, a recursive-descent parser
// and a tree-walking interpreter. Implement Tokenize and Run.
package interpreter

import "fmt"

// LangError is a syntax, runtime or limit error.
type LangError struct {
	Kind   string // KindSyntax, KindRuntime or KindLimit
	Line   int
	Msg    string
	Output []string // lines printed before the failure
}

func (e *LangError) Error() string { return fmt.Sprintf("[line %d] %s", e.Line, e.Msg) }

// Error kinds.
const (
	KindSyntax  = "syntax"
	KindRuntime = "runtime"
	KindLimit   = "limit"
)

func newError(kind string, line int, msg string, output []string) *LangError {
	if output == nil {
		output = []string{}
	}
	return &LangError{Kind: kind, Line: line, Msg: msg, Output: output}
}

// TokenType names a kind of token.
type TokenType string

// Token types.
const (
	LeftParen    TokenType = "LEFT_PAREN"
	RightParen   TokenType = "RIGHT_PAREN"
	LeftBrace    TokenType = "LEFT_BRACE"
	RightBrace   TokenType = "RIGHT_BRACE"
	LeftBracket  TokenType = "LEFT_BRACKET"
	RightBracket TokenType = "RIGHT_BRACKET"
	Comma        TokenType = "COMMA"
	Semicolon    TokenType = "SEMICOLON"
	Plus         TokenType = "PLUS"
	Minus        TokenType = "MINUS"
	Star         TokenType = "STAR"
	Slash        TokenType = "SLASH"
	Percent      TokenType = "PERCENT"
	Bang         TokenType = "BANG"
	BangEqual    TokenType = "BANG_EQUAL"
	Equal        TokenType = "EQUAL"
	EqualEqual   TokenType = "EQUAL_EQUAL"
	Greater      TokenType = "GREATER"
	GreaterEqual TokenType = "GREATER_EQUAL"
	Less         TokenType = "LESS"
	LessEqual    TokenType = "LESS_EQUAL"

	Number     TokenType = "NUMBER"
	String     TokenType = "STRING"
	Identifier TokenType = "IDENTIFIER"

	And    TokenType = "AND"
	Or     TokenType = "OR"
	Var    TokenType = "VAR"
	Fun    TokenType = "FUN"
	If     TokenType = "IF"
	Else   TokenType = "ELSE"
	While  TokenType = "WHILE"
	For    TokenType = "FOR"
	Return TokenType = "RETURN"
	Print  TokenType = "PRINT"
	True   TokenType = "TRUE"
	False  TokenType = "FALSE"
	Nil    TokenType = "NIL"

	EOF TokenType = "EOF"
)

// Token is one lexeme. Literal is a float64 for NUMBER, a string for STRING
// and nil for every other type.
type Token struct {
	Type    TokenType
	Lexeme  string
	Literal any
	Line    int
}

// Options are the limits for Run. A zero field selects the default.
type Options struct {
	MaxSteps int // default DefaultMaxSteps
	MaxDepth int // default DefaultMaxDepth
}

// Default limits.
const (
	DefaultMaxSteps = 1_000_000
	DefaultMaxDepth = 200
)

// Result is what a successful Run returns.
type Result struct {
	Output []string
}

// Tokenize scans source into tokens that end with an EOF token. It returns a
// *LangError of kind KindSyntax for an unexpected character, an invalid escape
// or an unterminated string.
func Tokenize(source string) ([]Token, error) { panic("TODO: Tokenize") }

// Run parses and executes a program and returns the printed lines. Errors are
// *LangError values: KindSyntax (reported before anything runs), KindRuntime or
// KindLimit (more than MaxSteps evaluations or MaxDepth nested calls).
func Run(source string, opts Options) (Result, error) { panic("TODO: Run") }
