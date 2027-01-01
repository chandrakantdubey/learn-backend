// Package interpreter implements Tiny: a scanner, a recursive-descent parser
// and a tree-walking interpreter.
package interpreter

import (
	"fmt"
	"math"
	"strconv"
	"strings"
	"unicode/utf8"
)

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

// ------------------------------------------------------------------ scanner

var keywords = map[string]TokenType{
	"and": And, "or": Or, "var": Var, "fun": Fun, "if": If, "else": Else, "while": While, "for": For,
	"return": Return, "print": Print, "true": True, "false": False, "nil": Nil,
}

var single = map[rune]TokenType{
	'(': LeftParen, ')': RightParen, '{': LeftBrace, '}': RightBrace, '[': LeftBracket, ']': RightBracket,
	',': Comma, ';': Semicolon, '+': Plus, '-': Minus, '*': Star, '%': Percent,
}

var pairs = map[rune][2]TokenType{
	'!': {Bang, BangEqual}, '=': {Equal, EqualEqual}, '<': {Less, LessEqual}, '>': {Greater, GreaterEqual},
}

func isDigit(c rune) bool { return c >= '0' && c <= '9' }
func isAlpha(c rune) bool {
	return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '_'
}

// Tokenize scans source into tokens that end with an EOF token.
func Tokenize(source string) ([]Token, error) {
	src := []rune(source)
	at := func(k int) rune {
		if k < len(src) {
			return src[k]
		}
		return 0
	}
	var tokens []Token
	i, line := 0, 1
	for i < len(src) {
		c := src[i]
		switch {
		case c == '\n':
			line++
			i++
		case c == ' ' || c == '\t' || c == '\r':
			i++
		case c == '/' && at(i+1) == '/':
			for i < len(src) && src[i] != '\n' {
				i++
			}
		case c == '/':
			tokens = append(tokens, Token{Slash, "/", nil, line})
			i++
		case single[c] != "":
			tokens = append(tokens, Token{single[c], string(c), nil, line})
			i++
		case pairs[c][0] != "":
			if at(i+1) == '=' {
				tokens = append(tokens, Token{pairs[c][1], string(c) + "=", nil, line})
				i += 2
			} else {
				tokens = append(tokens, Token{pairs[c][0], string(c), nil, line})
				i++
			}
		case c == '"':
			startLine := line
			var value []rune
			j := i + 1
			for {
				if j >= len(src) {
					return nil, newError(KindSyntax, startLine, "Unterminated string", nil)
				}
				d := src[j]
				if d == '"' {
					break
				}
				if d == '\n' {
					line++
				}
				if d == '\\' {
					var r rune
					switch e := at(j + 1); e {
					case 'n':
						r = '\n'
					case 't':
						r = '\t'
					case '"':
						r = '"'
					case '\\':
						r = '\\'
					default:
						esc := ""
						if j+1 < len(src) {
							esc = string(e)
						}
						return nil, newError(KindSyntax, line, "Invalid escape sequence \\"+esc, nil)
					}
					value = append(value, r)
					j += 2
					continue
				}
				value = append(value, d)
				j++
			}
			tokens = append(tokens, Token{String, string(src[i : j+1]), string(value), startLine})
			i = j + 1
		case isDigit(c):
			j := i
			for isDigit(at(j)) {
				j++
			}
			if at(j) == '.' && isDigit(at(j+1)) {
				j++
				for isDigit(at(j)) {
					j++
				}
			}
			text := string(src[i:j])
			n, _ := strconv.ParseFloat(text, 64)
			tokens = append(tokens, Token{Number, text, n, line})
			i = j
		case isAlpha(c):
			j := i
			for j < len(src) && (isAlpha(src[j]) || isDigit(src[j])) {
				j++
			}
			word := string(src[i:j])
			typ, ok := keywords[word]
			if !ok {
				typ = Identifier
			}
			tokens = append(tokens, Token{typ, word, nil, line})
			i = j
		default:
			return nil, newError(KindSyntax, line, fmt.Sprintf("Unexpected character '%c'", c), nil)
		}
	}
	tokens = append(tokens, Token{EOF, "", nil, line})
	return tokens, nil
}

// ------------------------------------------------------------------ AST

type node interface{ nodeLine() int }

type (
	literal struct {
		value any
		line  int
	}
	listExpr struct{ items []node }
	variable struct {
		name string
		line int
	}
	assign struct {
		name  string
		value node
		line  int
	}
	unary struct {
		op      TokenType
		operand node
		line    int
	}
	logical struct {
		op          TokenType
		left, right node
		line        int
	}
	binary struct {
		op          TokenType
		left, right node
		line        int
	}
	call struct {
		callee node
		args   []node
		line   int
	}
	index struct {
		target, index node
		line          int
	}
	setIndex struct {
		target, index, value node
		line                 int
	}
	exprStmt struct {
		expr node
		line int
	}
	printStmt struct {
		value node
		line  int
	}
	varStmt struct {
		name string
		init node
		line int
	}
	funStmt struct {
		name   string
		params []string
		body   []node
		line   int
	}
	blockStmt struct{ body []node }
	ifStmt    struct {
		cond, then, otherwise node
		line                  int
	}
	whileStmt struct {
		cond, body node
		line       int
	}
	returnStmt struct {
		value node
		line  int
	}
)

func (n *literal) nodeLine() int    { return n.line }
func (n *listExpr) nodeLine() int   { return 0 }
func (n *variable) nodeLine() int   { return n.line }
func (n *assign) nodeLine() int     { return n.line }
func (n *unary) nodeLine() int      { return n.line }
func (n *logical) nodeLine() int    { return n.line }
func (n *binary) nodeLine() int     { return n.line }
func (n *call) nodeLine() int       { return n.line }
func (n *index) nodeLine() int      { return n.line }
func (n *setIndex) nodeLine() int   { return n.line }
func (n *exprStmt) nodeLine() int   { return n.line }
func (n *printStmt) nodeLine() int  { return n.line }
func (n *varStmt) nodeLine() int    { return n.line }
func (n *funStmt) nodeLine() int    { return n.line }
func (n *blockStmt) nodeLine() int  { return 0 }
func (n *ifStmt) nodeLine() int     { return n.line }
func (n *whileStmt) nodeLine() int  { return n.line }
func (n *returnStmt) nodeLine() int { return n.line }

// ------------------------------------------------------------------ parser

// The parser reports errors by panicking with a *LangError; parse recovers it.
type parser struct {
	tokens        []Token
	current       int
	functionDepth int
}

func parse(tokens []Token) (program []node, err error) {
	defer func() {
		if r := recover(); r != nil {
			le, ok := r.(*LangError)
			if !ok {
				panic(r)
			}
			program, err = nil, le
		}
	}()
	p := &parser{tokens: tokens}
	for !p.check(EOF) {
		program = append(program, p.declaration())
	}
	return program, nil
}

func (p *parser) peek() Token     { return p.tokens[p.current] }
func (p *parser) previous() Token { return p.tokens[p.current-1] }
func (p *parser) check(t TokenType) bool {
	return p.peek().Type == t
}
func (p *parser) advance() Token {
	t := p.tokens[p.current]
	p.current++
	return t
}
func (p *parser) match(types ...TokenType) bool {
	for _, t := range types {
		if p.check(t) {
			p.advance()
			return true
		}
	}
	return false
}
func (p *parser) fail(token Token, message string) *LangError {
	where := "'" + token.Lexeme + "'"
	if token.Type == EOF {
		where = "end of input"
	}
	return newError(KindSyntax, token.Line, message+" at "+where, nil)
}
func (p *parser) consume(t TokenType, message string) Token {
	if p.check(t) {
		return p.advance()
	}
	panic(p.fail(p.peek(), message))
}

func (p *parser) declaration() node {
	if p.match(Var) {
		return p.varDecl()
	}
	if p.match(Fun) {
		return p.funDecl()
	}
	return p.statement()
}

func (p *parser) varDecl() *varStmt {
	name := p.consume(Identifier, "Expected variable name")
	var init node
	if p.match(Equal) {
		init = p.expression()
	}
	p.consume(Semicolon, "Expected ';' after variable declaration")
	return &varStmt{name.Lexeme, init, name.Line}
}

func (p *parser) funDecl() node {
	name := p.consume(Identifier, "Expected function name")
	p.consume(LeftParen, "Expected '(' after function name")
	var params []string
	if !p.check(RightParen) {
		params = append(params, p.consume(Identifier, "Expected parameter name").Lexeme)
		for p.match(Comma) {
			params = append(params, p.consume(Identifier, "Expected parameter name").Lexeme)
		}
	}
	p.consume(RightParen, "Expected ')' after parameters")
	p.consume(LeftBrace, "Expected '{' before function body")
	p.functionDepth++
	body := p.block()
	p.functionDepth--
	return &funStmt{name.Lexeme, params, body, name.Line}
}

func (p *parser) block() []node {
	var body []node
	for !p.check(RightBrace) && !p.check(EOF) {
		body = append(body, p.declaration())
	}
	p.consume(RightBrace, "Expected '}' after block")
	return body
}

func (p *parser) statement() node {
	switch {
	case p.match(Print):
		line := p.previous().Line
		value := p.expression()
		p.consume(Semicolon, "Expected ';' after value")
		return &printStmt{value, line}
	case p.match(LeftBrace):
		return &blockStmt{p.block()}
	case p.match(If):
		line := p.previous().Line
		p.consume(LeftParen, "Expected '(' after 'if'")
		cond := p.expression()
		p.consume(RightParen, "Expected ')' after condition")
		then := p.statement()
		var otherwise node
		if p.match(Else) {
			otherwise = p.statement()
		}
		return &ifStmt{cond, then, otherwise, line}
	case p.match(While):
		line := p.previous().Line
		p.consume(LeftParen, "Expected '(' after 'while'")
		cond := p.expression()
		p.consume(RightParen, "Expected ')' after condition")
		return &whileStmt{cond, p.statement(), line}
	case p.match(For):
		return p.forStatement()
	case p.match(Return):
		keyword := p.previous()
		if p.functionDepth == 0 {
			panic(p.fail(keyword, "Can't return from top-level code"))
		}
		var value node
		if !p.check(Semicolon) {
			value = p.expression()
		}
		p.consume(Semicolon, "Expected ';' after return value")
		return &returnStmt{value, keyword.Line}
	}
	expr := p.expression()
	p.consume(Semicolon, "Expected ';' after expression")
	return &exprStmt{expr, p.previous().Line}
}

func (p *parser) forStatement() node {
	line := p.previous().Line
	p.consume(LeftParen, "Expected '(' after 'for'")
	var init node
	switch {
	case p.match(Semicolon):
	case p.match(Var):
		init = p.varDecl()
	default:
		expr := p.expression()
		p.consume(Semicolon, "Expected ';' after loop initializer")
		init = &exprStmt{expr, line}
	}
	var cond node = &literal{true, 0}
	if !p.check(Semicolon) {
		cond = p.expression()
	}
	p.consume(Semicolon, "Expected ';' after loop condition")
	var step node
	if !p.check(RightParen) {
		step = p.expression()
	}
	p.consume(RightParen, "Expected ')' after for clauses")
	body := p.statement()
	if step != nil {
		body = &blockStmt{[]node{body, &exprStmt{step, line}}}
	}
	var loop node = &whileStmt{cond, body, line}
	if init != nil {
		loop = &blockStmt{[]node{init, loop}}
	}
	return loop
}

func (p *parser) expression() node { return p.assignment() }

func (p *parser) assignment() node {
	expr := p.binary(0)
	if p.match(Equal) {
		equals := p.previous()
		value := p.assignment()
		switch t := expr.(type) {
		case *variable:
			return &assign{t.name, value, equals.Line}
		case *index:
			return &setIndex{t.target, t.index, value, equals.Line}
		}
		panic(p.fail(equals, "Invalid assignment target"))
	}
	return expr
}

var levels = [][]TokenType{
	{Or},
	{And},
	{EqualEqual, BangEqual},
	{Greater, GreaterEqual, Less, LessEqual},
	{Plus, Minus},
	{Star, Slash, Percent},
}

func (p *parser) binary(level int) node {
	if level == len(levels) {
		return p.unary()
	}
	left := p.binary(level + 1)
	for p.match(levels[level]...) {
		op := p.previous()
		right := p.binary(level + 1)
		if op.Type == And || op.Type == Or {
			left = &logical{op.Type, left, right, op.Line}
		} else {
			left = &binary{op.Type, left, right, op.Line}
		}
	}
	return left
}

func (p *parser) unary() node {
	if p.match(Bang, Minus) {
		op := p.previous()
		return &unary{op.Type, p.unary(), op.Line}
	}
	return p.call()
}

func (p *parser) call() node {
	expr := p.primary()
	for {
		switch {
		case p.match(LeftParen):
			paren := p.previous()
			var args []node
			if !p.check(RightParen) {
				args = append(args, p.expression())
				for p.match(Comma) {
					args = append(args, p.expression())
				}
			}
			p.consume(RightParen, "Expected ')' after arguments")
			expr = &call{expr, args, paren.Line}
		case p.match(LeftBracket):
			bracket := p.previous()
			idx := p.expression()
			p.consume(RightBracket, "Expected ']' after index")
			expr = &index{expr, idx, bracket.Line}
		default:
			return expr
		}
	}
}

func (p *parser) primary() node {
	switch {
	case p.match(Number, String):
		return &literal{p.previous().Literal, 0}
	case p.match(True):
		return &literal{true, 0}
	case p.match(False):
		return &literal{false, 0}
	case p.match(Nil):
		return &literal{nil, 0}
	case p.match(Identifier):
		return &variable{p.previous().Lexeme, p.previous().Line}
	case p.match(LeftParen):
		expr := p.expression()
		p.consume(RightParen, "Expected ')' after expression")
		return expr
	case p.match(LeftBracket):
		var items []node
		if !p.check(RightBracket) {
			items = append(items, p.expression())
			for p.match(Comma) {
				items = append(items, p.expression())
			}
		}
		p.consume(RightBracket, "Expected ']' after list items")
		return &listExpr{items}
	}
	panic(p.fail(p.peek(), "Expected expression"))
}

// ------------------------------------------------------------------ values

// Tiny values are nil, float64, string, bool, *list, *function and *native.
// Lists and functions compare by pointer identity.
type list struct{ items []any }

type function struct {
	decl    *funStmt
	closure *environment
}

type native struct {
	name  string
	arity int
	fn    func(line int, args []any) (any, error)
}

type environment struct {
	vars   map[string]any
	parent *environment
}

func newEnv(parent *environment) *environment {
	return &environment{vars: map[string]any{}, parent: parent}
}

func (e *environment) lookup(name string) *environment {
	for env := e; env != nil; env = env.parent {
		if _, ok := env.vars[name]; ok {
			return env
		}
	}
	return nil
}

func typeOf(v any) string {
	switch v.(type) {
	case nil:
		return "nil"
	case float64:
		return "number"
	case string:
		return "string"
	case bool:
		return "bool"
	case *list:
		return "list"
	}
	return "function"
}

// FormatNumber formats a number the way JavaScript's Number#toString does.
func FormatNumber(x float64) string {
	switch {
	case math.IsNaN(x):
		return "NaN"
	case x == 0:
		return "0"
	case math.IsInf(x, 1):
		return "Infinity"
	case math.IsInf(x, -1):
		return "-Infinity"
	}
	sign := ""
	if x < 0 {
		sign, x = "-", -x
	}
	s := strconv.FormatFloat(x, 'e', -1, 64) // d.ddde+XX
	mant, expText, _ := strings.Cut(s, "e")
	exp, _ := strconv.Atoi(expText)
	ds := strings.Replace(mant, ".", "", 1)
	k := len(ds)
	n := exp + 1 // value = 0.ds * 10^n
	var body string
	switch {
	case k <= n && n <= 21:
		body = ds + strings.Repeat("0", n-k)
	case 0 < n && n <= 21:
		body = ds[:n] + "." + ds[n:]
	case -6 < n && n <= 0:
		body = "0." + strings.Repeat("0", -n) + ds
	default:
		e := n - 1
		m := ds
		if k > 1 {
			m = ds[:1] + "." + ds[1:]
		}
		esign := "+"
		if e < 0 {
			esign, e = "-", -e
		}
		body = m + "e" + esign + strconv.Itoa(e)
	}
	return sign + body
}

func quote(s string) string {
	var b strings.Builder
	b.WriteByte('"')
	for _, r := range s {
		switch r {
		case '"':
			b.WriteString(`\"`)
		case '\\':
			b.WriteString(`\\`)
		case '\n':
			b.WriteString(`\n`)
		case '\r':
			b.WriteString(`\r`)
		case '\t':
			b.WriteString(`\t`)
		case '\b':
			b.WriteString(`\b`)
		case '\f':
			b.WriteString(`\f`)
		default:
			if r < 0x20 {
				fmt.Fprintf(&b, `\u%04x`, r)
			} else {
				b.WriteRune(r)
			}
		}
	}
	b.WriteByte('"')
	return b.String()
}

func stringify(v any, nested bool) string {
	switch t := v.(type) {
	case nil:
		return "nil"
	case string:
		if nested {
			return quote(t)
		}
		return t
	case float64:
		return FormatNumber(t)
	case bool:
		return strconv.FormatBool(t)
	case *list:
		parts := make([]string, len(t.items))
		for i, item := range t.items {
			parts[i] = stringify(item, true)
		}
		return "[" + strings.Join(parts, ", ") + "]"
	case *function:
		return "<fn " + t.decl.name + ">"
	case *native:
		return "<native fn " + t.name + ">"
	}
	return "?"
}

func truthy(v any) bool {
	if v == nil {
		return false
	}
	b, ok := v.(bool)
	return !ok || b
}

// parseNumber mirrors JavaScript's Number(text) for decimal text. It reports
// false for blank text, text that is not a number and non-finite results.
func parseNumber(s string) (float64, bool) {
	s = strings.TrimSpace(s)
	if s == "" {
		return 0, false
	}
	i := 0
	if s[0] == '+' || s[0] == '-' {
		i++
	}
	digits := 0
	for i < len(s) && isDigit(rune(s[i])) {
		i++
		digits++
	}
	if i < len(s) && s[i] == '.' {
		i++
		for i < len(s) && isDigit(rune(s[i])) {
			i++
			digits++
		}
	}
	if digits == 0 {
		return 0, false
	}
	if i < len(s) && (s[i] == 'e' || s[i] == 'E') {
		i++
		if i < len(s) && (s[i] == '+' || s[i] == '-') {
			i++
		}
		expDigits := 0
		for i < len(s) && isDigit(rune(s[i])) {
			i++
			expDigits++
		}
		if expDigits == 0 {
			return 0, false
		}
	}
	if i != len(s) {
		return 0, false
	}
	f, _ := strconv.ParseFloat(s, 64) // an overflow yields +-Inf, rejected below
	if math.IsInf(f, 0) {
		return 0, false
	}
	return f, true
}

// ------------------------------------------------------------------ interpreter

type interpreter struct {
	maxSteps, maxDepth int
	steps, depth       int
	output             []string
	globals            *environment
}

// returning carries a return value up through execute.
type returning struct{ value any }

// Run parses and executes a program. Errors are *LangError values.
func Run(source string, opts Options) (Result, error) {
	if opts.MaxSteps == 0 {
		opts.MaxSteps = DefaultMaxSteps
	}
	if opts.MaxDepth == 0 {
		opts.MaxDepth = DefaultMaxDepth
	}
	tokens, err := Tokenize(source)
	if err != nil {
		return Result{}, err
	}
	program, err := parse(tokens)
	if err != nil {
		return Result{}, err
	}
	in := &interpreter{maxSteps: opts.MaxSteps, maxDepth: opts.MaxDepth, output: []string{}, globals: newEnv(nil)}
	in.defineBuiltins()
	if _, err := in.executeBlock(program, in.globals); err != nil {
		return Result{}, err
	}
	return Result{Output: in.output}, nil
}

func (in *interpreter) runtime(line int, format string, args ...any) error {
	return newError(KindRuntime, line, fmt.Sprintf(format, args...), in.output)
}

func (in *interpreter) tick(line int) error {
	in.steps++
	if in.steps > in.maxSteps {
		return newError(KindLimit, line, "Step limit exceeded", in.output)
	}
	return nil
}

func (in *interpreter) defineBuiltins() {
	define := func(name string, arity int, fn func(line int, args []any) (any, error)) {
		in.globals.vars[name] = &native{name, arity, fn}
	}
	define("len", 1, func(line int, args []any) (any, error) {
		switch x := args[0].(type) {
		case string:
			return float64(utf8.RuneCountInString(x)), nil
		case *list:
			return float64(len(x.items)), nil
		}
		return nil, in.runtime(line, "len() expects a string or list")
	})
	define("push", 2, func(line int, args []any) (any, error) {
		l, ok := args[0].(*list)
		if !ok {
			return nil, in.runtime(line, "push() expects a list")
		}
		l.items = append(l.items, args[1])
		return nil, nil
	})
	define("pop", 1, func(line int, args []any) (any, error) {
		l, ok := args[0].(*list)
		if !ok {
			return nil, in.runtime(line, "pop() expects a list")
		}
		if len(l.items) == 0 {
			return nil, in.runtime(line, "pop() from an empty list")
		}
		last := l.items[len(l.items)-1]
		l.items = l.items[:len(l.items)-1]
		return last, nil
	})
	define("str", 1, func(line int, args []any) (any, error) { return stringify(args[0], false), nil })
	define("num", 1, func(line int, args []any) (any, error) {
		s, ok := args[0].(string)
		if !ok {
			return nil, in.runtime(line, "num() expects a string")
		}
		if f, ok := parseNumber(s); ok {
			return f, nil
		}
		return nil, nil
	})
	define("type", 1, func(line int, args []any) (any, error) { return typeOf(args[0]), nil })
}

func (in *interpreter) callValue(callee any, args []any, line int) (any, error) {
	if n, ok := callee.(*native); ok {
		if len(args) != n.arity {
			return nil, in.runtime(line, "Expected %d arguments but got %d", n.arity, len(args))
		}
		return n.fn(line, args)
	}
	f, ok := callee.(*function)
	if !ok {
		return nil, in.runtime(line, "Can only call functions")
	}
	if len(args) != len(f.decl.params) {
		return nil, in.runtime(line, "Expected %d arguments but got %d", len(f.decl.params), len(args))
	}
	in.depth++
	defer func() { in.depth-- }()
	if in.depth > in.maxDepth {
		return nil, newError(KindLimit, line, "Call depth exceeded", in.output)
	}
	env := newEnv(f.closure)
	for i, p := range f.decl.params {
		env.vars[p] = args[i]
	}
	ret, err := in.executeBlock(f.decl.body, env)
	if err != nil {
		return nil, err
	}
	if ret != nil {
		return ret.value, nil
	}
	return nil, nil
}

// checkIndex validates an index and returns it as an int.
func (in *interpreter) checkIndex(line int, target, idx any) (int, error) {
	length := 0
	switch t := target.(type) {
	case string:
		length = utf8.RuneCountInString(t)
	case *list:
		length = len(t.items)
	default:
		return 0, in.runtime(line, "Only lists and strings can be indexed")
	}
	f, ok := idx.(float64)
	if !ok || math.IsInf(f, 0) || math.IsNaN(f) || f != math.Trunc(f) {
		return 0, in.runtime(line, "Index must be an integer")
	}
	if f < 0 || f >= float64(length) {
		return 0, in.runtime(line, "Index %s out of range", FormatNumber(f))
	}
	return int(f), nil
}

func (in *interpreter) evaluate(n node, env *environment) (any, error) {
	if err := in.tick(n.nodeLine()); err != nil {
		return nil, err
	}
	switch n := n.(type) {
	case *literal:
		return n.value, nil
	case *listExpr:
		items := make([]any, 0, len(n.items))
		for _, item := range n.items {
			v, err := in.evaluate(item, env)
			if err != nil {
				return nil, err
			}
			items = append(items, v)
		}
		return &list{items}, nil
	case *variable:
		scope := env.lookup(n.name)
		if scope == nil {
			return nil, in.runtime(n.line, "Undefined variable '%s'", n.name)
		}
		return scope.vars[n.name], nil
	case *assign:
		value, err := in.evaluate(n.value, env)
		if err != nil {
			return nil, err
		}
		scope := env.lookup(n.name)
		if scope == nil {
			return nil, in.runtime(n.line, "Undefined variable '%s'", n.name)
		}
		scope.vars[n.name] = value
		return value, nil
	case *unary:
		v, err := in.evaluate(n.operand, env)
		if err != nil {
			return nil, err
		}
		if n.op == Bang {
			return !truthy(v), nil
		}
		f, ok := v.(float64)
		if !ok {
			return nil, in.runtime(n.line, "Operand must be a number")
		}
		return -f, nil
	case *logical:
		left, err := in.evaluate(n.left, env)
		if err != nil {
			return nil, err
		}
		if (n.op == Or) == truthy(left) {
			return left, nil
		}
		return in.evaluate(n.right, env)
	case *binary:
		return in.evalBinary(n, env)
	case *call:
		callee, err := in.evaluate(n.callee, env)
		if err != nil {
			return nil, err
		}
		args := make([]any, 0, len(n.args))
		for _, a := range n.args {
			v, err := in.evaluate(a, env)
			if err != nil {
				return nil, err
			}
			args = append(args, v)
		}
		return in.callValue(callee, args, n.line)
	case *index:
		target, err := in.evaluate(n.target, env)
		if err != nil {
			return nil, err
		}
		idx, err := in.evaluate(n.index, env)
		if err != nil {
			return nil, err
		}
		i, err := in.checkIndex(n.line, target, idx)
		if err != nil {
			return nil, err
		}
		if s, ok := target.(string); ok {
			return string([]rune(s)[i]), nil
		}
		return target.(*list).items[i], nil
	case *setIndex:
		target, err := in.evaluate(n.target, env)
		if err != nil {
			return nil, err
		}
		idx, err := in.evaluate(n.index, env)
		if err != nil {
			return nil, err
		}
		l, ok := target.(*list)
		if !ok {
			return nil, in.runtime(n.line, "Only lists support index assignment")
		}
		i, err := in.checkIndex(n.line, target, idx)
		if err != nil {
			return nil, err
		}
		value, err := in.evaluate(n.value, env)
		if err != nil {
			return nil, err
		}
		l.items[i] = value
		return value, nil
	}
	panic(fmt.Sprintf("unknown expression %T", n))
}

func (in *interpreter) evalBinary(n *binary, env *environment) (any, error) {
	a, err := in.evaluate(n.left, env)
	if err != nil {
		return nil, err
	}
	b, err := in.evaluate(n.right, env)
	if err != nil {
		return nil, err
	}
	af, aNum := a.(float64)
	bf, bNum := b.(float64)
	as, aStr := a.(string)
	bs, bStr := b.(string)
	bothNum := aNum && bNum
	bothStr := aStr && bStr
	switch n.op {
	case Plus:
		if bothNum {
			return af + bf, nil
		}
		if bothStr {
			return as + bs, nil
		}
		return nil, in.runtime(n.line, "Operands must be two numbers or two strings")
	case EqualEqual:
		return a == b, nil
	case BangEqual:
		return a != b, nil
	case Minus, Star, Slash, Percent:
		if !bothNum {
			return nil, in.runtime(n.line, "Operands must be numbers")
		}
		switch n.op {
		case Minus:
			return af - bf, nil
		case Star:
			return af * bf, nil
		}
		if bf == 0 {
			return nil, in.runtime(n.line, "Division by zero")
		}
		if n.op == Slash {
			return af / bf, nil
		}
		return math.Mod(af, bf), nil
	}
	if !bothNum && !bothStr {
		return nil, in.runtime(n.line, "Operands must be two numbers or two strings")
	}
	if bothNum {
		switch n.op {
		case Greater:
			return af > bf, nil
		case GreaterEqual:
			return af >= bf, nil
		case Less:
			return af < bf, nil
		}
		return af <= bf, nil
	}
	switch n.op {
	case Greater:
		return as > bs, nil
	case GreaterEqual:
		return as >= bs, nil
	case Less:
		return as < bs, nil
	}
	return as <= bs, nil
}

func (in *interpreter) execute(n node, env *environment) (*returning, error) {
	if err := in.tick(n.nodeLine()); err != nil {
		return nil, err
	}
	switch n := n.(type) {
	case *exprStmt:
		_, err := in.evaluate(n.expr, env)
		return nil, err
	case *printStmt:
		v, err := in.evaluate(n.value, env)
		if err != nil {
			return nil, err
		}
		in.output = append(in.output, stringify(v, false))
		return nil, nil
	case *varStmt:
		var v any
		if n.init != nil {
			var err error
			if v, err = in.evaluate(n.init, env); err != nil {
				return nil, err
			}
		}
		env.vars[n.name] = v
		return nil, nil
	case *funStmt:
		env.vars[n.name] = &function{n, env}
		return nil, nil
	case *blockStmt:
		return in.executeBlock(n.body, newEnv(env))
	case *ifStmt:
		c, err := in.evaluate(n.cond, env)
		if err != nil {
			return nil, err
		}
		if truthy(c) {
			return in.execute(n.then, env)
		}
		if n.otherwise != nil {
			return in.execute(n.otherwise, env)
		}
		return nil, nil
	case *whileStmt:
		for {
			c, err := in.evaluate(n.cond, env)
			if err != nil {
				return nil, err
			}
			if !truthy(c) {
				return nil, nil
			}
			if ret, err := in.execute(n.body, env); err != nil || ret != nil {
				return ret, err
			}
		}
	case *returnStmt:
		var v any
		if n.value != nil {
			var err error
			if v, err = in.evaluate(n.value, env); err != nil {
				return nil, err
			}
		}
		return &returning{v}, nil
	}
	panic(fmt.Sprintf("unknown statement %T", n))
}

func (in *interpreter) executeBlock(statements []node, env *environment) (*returning, error) {
	for _, s := range statements {
		if ret, err := in.execute(s, env); err != nil || ret != nil {
			return ret, err
		}
	}
	return nil, nil
}
