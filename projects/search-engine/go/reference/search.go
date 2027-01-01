// Package searchengine is a full-text search engine: an inverted index with
// BM25 ranking, a small query language, snippets and suggestions.
package searchengine

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"sort"
	"strings"
	"unicode"
	"unicode/utf8"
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

// Tokenize splits text into lower-cased indexable tokens: maximal runs of
// letters and digits, minus stop words.
func Tokenize(text string) []Token {
	var tokens []Token
	position := 0
	start := -1
	flush := func(end int) {
		word := text[start:end]
		term := strings.ToLower(word)
		if !StopWords[term] {
			tokens = append(tokens, Token{Term: term, Position: position, Start: start, End: end})
		}
		position++
		start = -1
	}
	for i, r := range text {
		if unicode.IsLetter(r) || unicode.IsNumber(r) {
			if start < 0 {
				start = i
			}
		} else if start >= 0 {
			flush(i)
		}
	}
	if start >= 0 {
		flush(len(text))
	}
	return tokens
}

var htmlEscaper = strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;", `"`, "&quot;", "'", "&#39;")

type mode int

const (
	should mode = iota
	must
	not
)

type clauseTerm struct {
	term   string
	offset int
}

type clause struct {
	mode  mode
	terms []clauseTerm
}

// rawClause is one chunk of the query: an optional sign and either a quoted
// phrase or a run of non-space characters.
type rawClause struct {
	sign byte // '+', '-' or 0
	text string
}

// splitQuery finds clauses the way the regular expression
// ([+-]?)(?:"([^"]*)"|(\S+)) would, scanning left to right.
func splitQuery(query string) []rawClause {
	r := []rune(query)
	var out []rawClause
	isSpace := func(c rune) bool { return unicode.IsSpace(c) }
	closing := func(from int) int { // index of the closing quote, or -1
		for j := from; j < len(r); j++ {
			if r[j] == '"' {
				return j
			}
		}
		return -1
	}
	chunk := func(from int) int { // end of a run of non-space characters
		j := from
		for j < len(r) && !isSpace(r[j]) {
			j++
		}
		return j
	}
	i := 0
	for i < len(r) {
		if isSpace(r[i]) {
			i++
			continue
		}
		var sign byte
		k := i
		if (r[i] == '+' || r[i] == '-') && i+1 < len(r) && !isSpace(r[i+1]) {
			sign = byte(r[i])
			k = i + 1
		}
		if r[k] == '"' {
			if end := closing(k + 1); end >= 0 {
				out = append(out, rawClause{sign, string(r[k+1 : end])})
				i = end + 1
				continue
			}
		}
		end := chunk(k)
		out = append(out, rawClause{sign, string(r[k:end])})
		i = end
	}
	return out
}

func parseQuery(query string) []clause {
	var clauses []clause
	seen := map[string]bool{}
	for _, raw := range splitQuery(query) {
		tokens := Tokenize(raw.text)
		if len(tokens) == 0 {
			continue
		}
		m := should
		switch raw.sign {
		case '+':
			m = must
		case '-':
			m = not
		}
		base := tokens[0].Position
		terms := make([]clauseTerm, len(tokens))
		var key strings.Builder
		key.WriteString(string(rune('0' + m)))
		for i, t := range tokens {
			terms[i] = clauseTerm{t.Term, t.Position - base}
			fmt.Fprintf(&key, "|%s:%d", t.Term, t.Position-base)
		}
		if !seen[key.String()] {
			seen[key.String()] = true
			clauses = append(clauses, clause{m, terms})
		}
	}
	return clauses
}

type document struct {
	text   string
	length int
	terms  []string // distinct terms, to clean the postings on removal
	seq    int      // insertion order, used by Serialize
}

// Index is an in-memory inverted index. It is not safe for concurrent use.
type Index struct {
	params      Params
	postings    map[string]map[string][]int // term -> doc id -> positions
	docs        map[string]*document
	totalLength int
	seq         int
}

// NewIndex creates an empty index.
func NewIndex(p Params) *Index {
	return &Index{params: p, postings: map[string]map[string][]int{}, docs: map[string]*document{}}
}

// Remove deletes a document and reports whether it existed.
func (ix *Index) Remove(id string) bool {
	doc, ok := ix.docs[id]
	if !ok {
		return false
	}
	for _, term := range doc.terms {
		list := ix.postings[term]
		delete(list, id)
		if len(list) == 0 {
			delete(ix.postings, term)
		}
	}
	ix.totalLength -= doc.length
	delete(ix.docs, id)
	return true
}

// Add indexes a document. An existing id is replaced.
func (ix *Index) Add(id, text string) {
	ix.Remove(id)
	tokens := Tokenize(text)
	var terms []string
	for _, t := range tokens {
		list := ix.postings[t.Term]
		if list == nil {
			list = map[string][]int{}
			ix.postings[t.Term] = list
		}
		if _, ok := list[id]; !ok {
			terms = append(terms, t.Term)
		}
		list[id] = append(list[id], t.Position)
	}
	ix.seq++
	ix.docs[id] = &document{text: text, length: len(tokens), terms: terms, seq: ix.seq}
	ix.totalLength += len(tokens)
}

// matches returns doc id -> term frequency (or phrase frequency) for a clause.
func (ix *Index) matches(c clause) map[string]int {
	result := map[string]int{}
	first := ix.postings[c.terms[0].term]
	if first == nil {
		return result
	}
	if len(c.terms) == 1 {
		for id, positions := range first {
			result[id] = len(positions)
		}
		return result
	}
	type other struct {
		offset int
		list   map[string][]int
	}
	others := make([]other, 0, len(c.terms)-1)
	for _, t := range c.terms[1:] {
		list := ix.postings[t.term]
		if list == nil {
			return result
		}
		others = append(others, other{t.offset, list})
	}
	for id, positions := range first {
		sets := make([]map[int]bool, len(others))
		present := true
		for i, o := range others {
			ps, ok := o.list[id]
			if !ok {
				present = false
				break
			}
			sets[i] = make(map[int]bool, len(ps))
			for _, p := range ps {
				sets[i][p] = true
			}
		}
		if !present {
			continue
		}
		count := 0
		for _, p := range positions {
			all := true
			for i, o := range others {
				if !sets[i][p+o.offset] {
					all = false
					break
				}
			}
			if all {
				count++
			}
		}
		if count > 0 {
			result[id] = count
		}
	}
	return result
}

// Search runs a query and returns the best hits first, ties by id ascending.
func (ix *Index) Search(query string, opts ...SearchOption) ([]Result, error) {
	cfg := SearchConfig{Limit: 10}
	for _, o := range opts {
		o(&cfg)
	}
	if cfg.Limit < 1 {
		return nil, ErrInvalidLimit
	}
	clauses := parseQuery(query)
	hasPositive := false
	for _, c := range clauses {
		if c.mode != not {
			hasPositive = true
		}
	}
	if !hasPositive || len(ix.docs) == 0 {
		return []Result{}, nil
	}
	nDocs := float64(len(ix.docs))
	avgdl := float64(ix.totalLength) / nDocs
	if avgdl == 0 {
		avgdl = 1
	}
	tfs := make([]map[string]int, len(clauses))
	for i, c := range clauses {
		tfs[i] = ix.matches(c)
	}

	excluded := map[string]bool{}
	for i, c := range clauses {
		if c.mode == not {
			for id := range tfs[i] {
				excluded[id] = true
			}
		}
	}
	scores := map[string]float64{}
	for i, c := range clauses {
		if c.mode == not || len(tfs[i]) == 0 {
			continue
		}
		n := float64(len(tfs[i]))
		idf := math.Log(1 + (nDocs-n+0.5)/(n+0.5))
		for id, tf := range tfs[i] {
			dl := float64(ix.docs[id].length)
			f := float64(tf)
			norm := (f * (ix.params.K1 + 1)) / (f + ix.params.K1*(1-ix.params.B+(ix.params.B*dl)/avgdl))
			scores[id] += idf * norm
		}
	}
	results := []Result{}
	for id, score := range scores {
		if excluded[id] {
			continue
		}
		ok := true
		for i, c := range clauses {
			if c.mode == must {
				if _, has := tfs[i][id]; !has {
					ok = false
					break
				}
			}
		}
		if ok {
			results = append(results, Result{ID: id, Score: score})
		}
	}
	sort.Slice(results, func(a, b int) bool {
		if results[a].Score != results[b].Score {
			return results[a].Score > results[b].Score
		}
		return results[a].ID < results[b].ID
	})
	if len(results) > cfg.Limit {
		results = results[:cfg.Limit]
	}
	if cfg.Snippets {
		wanted := map[string]bool{}
		for _, c := range clauses {
			if c.mode != not {
				for _, t := range c.terms {
					wanted[t.term] = true
				}
			}
		}
		for i := range results {
			results[i].Snippet = snippetFor(ix.docs[results[i].ID].text, wanted)
		}
	}
	return results, nil
}

// back returns the byte index n characters before pos (or 0).
func back(text string, pos, n int) int {
	for ; n > 0 && pos > 0; n-- {
		_, size := utf8.DecodeLastRuneInString(text[:pos])
		pos -= size
	}
	return pos
}

// forward returns the byte index n characters after pos (or len(text)).
func forward(text string, pos, n int) int {
	for ; n > 0 && pos < len(text); n-- {
		_, size := utf8.DecodeRuneInString(text[pos:])
		pos += size
	}
	return pos
}

// snippetFor returns a window of about 30 characters on each side of the first
// matching token, with matching tokens in <b> tags.
func snippetFor(text string, wanted map[string]bool) string {
	tokens := Tokenize(text)
	var first *Token
	for i := range tokens {
		if wanted[tokens[i].Term] {
			first = &tokens[i]
			break
		}
	}
	if first == nil {
		end := forward(text, 0, 60)
		out := htmlEscaper.Replace(text[:end])
		if end < len(text) {
			out += "…"
		}
		return out
	}
	from := back(text, first.Start, 30)
	to := forward(text, first.End, 30)
	var out strings.Builder
	if from > 0 {
		out.WriteString("…")
	}
	cursor := from
	for _, t := range tokens {
		if t.Start < from || t.End > to || !wanted[t.Term] {
			continue
		}
		out.WriteString(htmlEscaper.Replace(text[cursor:t.Start]))
		out.WriteString("<b>" + htmlEscaper.Replace(text[t.Start:t.End]) + "</b>")
		cursor = t.End
	}
	out.WriteString(htmlEscaper.Replace(text[cursor:to]))
	if to < len(text) {
		out.WriteString("…")
	}
	return out.String()
}

// Suggest returns indexed terms that start with prefix, most frequent first.
func (ix *Index) Suggest(prefix string, limit int) []string {
	p := strings.ToLower(prefix)
	type entry struct {
		term string
		df   int
	}
	var found []entry
	for term, list := range ix.postings {
		if strings.HasPrefix(term, p) {
			found = append(found, entry{term, len(list)})
		}
	}
	sort.Slice(found, func(a, b int) bool {
		if found[a].df != found[b].df {
			return found[a].df > found[b].df
		}
		return found[a].term < found[b].term
	})
	out := []string{}
	for i := 0; i < len(found) && i < limit; i++ {
		out = append(out, found[i].term)
	}
	return out
}

// Stats reports the number of documents and terms and the mean document length.
func (ix *Index) Stats() Stats {
	s := Stats{Documents: len(ix.docs), Terms: len(ix.postings)}
	if s.Documents > 0 {
		s.AvgDocLength = float64(ix.totalLength) / float64(s.Documents)
	}
	return s
}

type serialized struct {
	K1   float64     `json:"k1"`
	B    float64     `json:"b"`
	Docs [][2]string `json:"docs"`
}

// Serialize returns the index as a JSON string. Documents are written in insertion order.
func (ix *Index) Serialize() (string, error) {
	ids := make([]string, 0, len(ix.docs))
	for id := range ix.docs {
		ids = append(ids, id)
	}
	sort.Slice(ids, func(a, b int) bool { return ix.docs[ids[a]].seq < ix.docs[ids[b]].seq })
	out := serialized{K1: ix.params.K1, B: ix.params.B, Docs: make([][2]string, 0, len(ids))}
	for _, id := range ids {
		out.Docs = append(out.Docs, [2]string{id, ix.docs[id].text})
	}
	data, err := json.Marshal(out)
	return string(data), err
}

// LoadIndex restores an index written by Serialize.
func LoadIndex(data string) (*Index, error) {
	var in serialized
	if err := json.Unmarshal([]byte(data), &in); err != nil {
		return nil, err
	}
	ix := NewIndex(Params{K1: in.K1, B: in.B})
	for _, d := range in.Docs {
		ix.Add(d[0], d[1])
	}
	return ix, nil
}
