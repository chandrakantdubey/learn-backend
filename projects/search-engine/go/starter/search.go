// Package searchengine is a full-text search engine: an inverted index with
// BM25 ranking, a small query language, snippets and suggestions.
package searchengine

import (
	"errors"
	"strings"
)

// StopWords are dropped from the index and from queries. They still occupy a position.
var StopWords = func() map[string]bool {
	m := map[string]bool{}
	for _, w := range strings.Fields("a an and are as at be but by for if in into is it no not of on or such that the their then there these they this to was will with") {
		m[w] = true
	}
	return m
}()

// ErrInvalidLimit is returned by Search when the limit is below 1.
var ErrInvalidLimit = errors.New("limit must be an integer >= 1")

// Token is one indexable word. Position is its index among all tokens,
// stop words included. Start and End are byte offsets into the original
// text, so text[Start:End] is the original spelling.
type Token struct {
	Term     string
	Position int
	Start    int
	End      int
}

// Result is one search hit. Snippet is empty unless WithSnippets was used.
type Result struct {
	ID      string
	Score   float64
	Snippet string
}

// Stats describes the index.
type Stats struct {
	Documents    int
	Terms        int
	AvgDocLength float64
}

// Params are the BM25 parameters.
type Params struct {
	K1 float64
	B  float64
}

// DefaultParams are k1 = 1.2 and b = 0.75.
var DefaultParams = Params{K1: 1.2, B: 0.75}

// SearchConfig holds the options of one Search call.
type SearchConfig struct {
	Limit    int
	Snippets bool
}

// SearchOption changes a SearchConfig.
type SearchOption func(*SearchConfig)

// WithLimit sets the maximum number of results (default 10). Search returns
// ErrInvalidLimit when n < 1.
func WithLimit(n int) SearchOption { return func(c *SearchConfig) { c.Limit = n } }

// WithSnippets asks Search to fill Result.Snippet.
func WithSnippets() SearchOption { return func(c *SearchConfig) { c.Snippets = true } }

// Tokenize splits text into lower-cased indexable tokens.
func Tokenize(text string) []Token {
	panic("TODO: Tokenize")
}

// Index is an in-memory inverted index. It is not safe for concurrent use.
type Index struct {
	params Params
}

// NewIndex creates an empty index.
func NewIndex(p Params) *Index {
	return &Index{params: p}
}

// Add indexes a document. An existing id is replaced.
func (ix *Index) Add(id, text string) {
	panic("TODO: Add")
}

// Remove deletes a document and reports whether it existed.
func (ix *Index) Remove(id string) bool {
	panic("TODO: Remove")
}

// Search runs a query and returns the best hits first, ties by id ascending.
func (ix *Index) Search(query string, opts ...SearchOption) ([]Result, error) {
	panic("TODO: Search")
}

// Suggest returns indexed terms that start with prefix, most frequent first.
func (ix *Index) Suggest(prefix string, limit int) []string {
	panic("TODO: Suggest")
}

// Stats reports the number of documents and terms and the mean document length.
func (ix *Index) Stats() Stats {
	panic("TODO: Stats")
}

// Serialize returns the index as a JSON string.
func (ix *Index) Serialize() (string, error) {
	panic("TODO: Serialize")
}

// LoadIndex restores an index written by Serialize.
func LoadIndex(data string) (*Index, error) {
	panic("TODO: LoadIndex")
}
