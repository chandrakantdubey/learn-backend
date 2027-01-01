package searchengine

import (
	"errors"
	"fmt"
	"math"
	"reflect"
	"sort"
	"strings"
	"testing"
	"time"
)

func near(a, b float64) bool { return math.Abs(a-b) <= 1e-9 }

func eq(t *testing.T, got, want any, msg ...any) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%v\n got: %#v\nwant: %#v", msg, got, want)
	}
}

func bm25(N, n, tf, dl, avgdl float64) float64 {
	const k1, b = 1.2, 0.75
	idf := math.Log(1 + (N-n+0.5)/(n+0.5))
	return idf * ((tf * (k1 + 1)) / (tf + k1*(1-b+(b*dl)/avgdl)))
}

func newIndex() *Index { return NewIndex(DefaultParams) }

func corpus() *Index {
	ix := newIndex()
	ix.Add("d1", "the quick brown fox")
	ix.Add("d2", "the lazy dog")
	ix.Add("d3", "quick quick fox jumps")
	return ix
}

func search(t *testing.T, ix *Index, q string, opts ...SearchOption) []Result {
	t.Helper()
	r, err := ix.Search(q, opts...)
	if err != nil {
		t.Fatalf("Search(%q): %v", q, err)
	}
	return r
}

// ids returns the result ids, never nil, so DeepEqual against []string{} works.
func ids(rs []Result) []string {
	out := []string{}
	for _, r := range rs {
		out = append(out, r.ID)
	}
	return out
}

func sorted(s []string) []string {
	sort.Strings(s)
	return s
}

func q(t *testing.T, ix *Index, query string) []string { t.Helper(); return ids(search(t, ix, query)) }

func terms(tokens []Token) []string {
	out := []string{}
	for _, tk := range tokens {
		out = append(out, tk.Term)
	}
	return out
}

// ------------------------------------------------------------------ tokenizer

func TestTokenizeLowerCasesSplitsKeepsDigitsTracksOffsets(t *testing.T) {
	defer guard(t)
	text := "Hello, World-42! It's café time."
	tokens := Tokenize(text)
	eq(t, terms(tokens), []string{"hello", "world", "42", "s", "café", "time"})
	for _, tk := range tokens {
		if strings.ToLower(text[tk.Start:tk.End]) != tk.Term {
			t.Fatalf("token %+v does not match text[%d:%d] = %q", tk, tk.Start, tk.End, text[tk.Start:tk.End])
		}
	}
	eq(t, text[tokens[0].Start:tokens[0].End], "Hello")
}

func TestTokenizeStopWordsKeepPositions(t *testing.T) {
	defer guard(t)
	tokens := Tokenize("The state of the art")
	got := [][2]any{}
	for _, tk := range tokens {
		got = append(got, [2]any{tk.Term, tk.Position})
	}
	eq(t, got, [][2]any{{"state", 1}, {"art", 4}})
	for _, s := range []string{"and or the", "", "...!!!"} {
		if n := len(Tokenize(s)); n != 0 {
			t.Fatalf("Tokenize(%q) returned %d tokens", s, n)
		}
	}
}

func TestTokenizeUnicode(t *testing.T) {
	defer guard(t)
	eq(t, terms(Tokenize("ÉCOLE Straße 日本語 привет")), []string{"école", "straße", "日本語", "привет"})
	eq(t, terms(Tokenize("naïve 🙂 emoji")), []string{"naïve", "emoji"})
}

// ------------------------------------------------------------------ indexing

func TestAddStatsRemoveReplace(t *testing.T) {
	defer guard(t)
	ix := corpus()
	eq(t, ix.Stats(), Stats{Documents: 3, Terms: 6, AvgDocLength: 3})
	eq(t, ix.Remove("d2"), true)
	eq(t, ix.Remove("d2"), false)
	eq(t, ix.Stats(), Stats{Documents: 2, Terms: 4, AvgDocLength: 3.5})
	eq(t, q(t, ix, "lazy dog"), []string{})
	ix.Add("d1", "completely different words")
	eq(t, q(t, ix, "brown"), []string{})
	eq(t, q(t, ix, "different"), []string{"d1"})
	eq(t, ix.Stats().Documents, 2)
}

func TestEmptyIndexReturnsNothing(t *testing.T) {
	defer guard(t)
	eq(t, q(t, newIndex(), "anything"), []string{})
	eq(t, newIndex().Stats(), Stats{})
}

// ------------------------------------------------------------------ ranking

func TestScoresFollowBM25(t *testing.T) {
	defer guard(t)
	r := search(t, corpus(), "quick")
	eq(t, ids(r), []string{"d3", "d1"})
	if want := bm25(3, 2, 2, 4, 3); !near(r[0].Score, want) {
		t.Fatalf("d3 %v want %v", r[0].Score, want)
	}
	if want := bm25(3, 2, 1, 3, 3); !near(r[1].Score, want) {
		t.Fatalf("d1 %v want %v", r[1].Score, want)
	}
}

func TestMultiTermQueriesSumScores(t *testing.T) {
	defer guard(t)
	r := search(t, corpus(), "quick fox")
	byID := map[string]float64{}
	for _, x := range r {
		byID[x.ID] = x.Score
	}
	expectedD1 := bm25(3, 2, 1, 3, 3) + bm25(3, 2, 1, 3, 3)
	expectedD3 := bm25(3, 2, 2, 4, 3) + bm25(3, 2, 1, 4, 3)
	if !near(byID["d1"], expectedD1) || !near(byID["d3"], expectedD3) {
		t.Fatalf("scores %v, want d1=%v d3=%v", byID, expectedD1, expectedD3)
	}
	eq(t, search(t, corpus(), "quick jumps")[0].ID, "d3")
	eq(t, sorted(q(t, corpus(), "lazy fox")), []string{"d1", "d2", "d3"})
	eq(t, search(t, corpus(), "lazy fox")[0].ID, "d2", "lazy is rarer than fox")
}

func TestShorterDocumentsWinOnEqualTermFrequency(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	ix.Add("short", "search engine")
	ix.Add("long", "search engine plus lots of other words that are not relevant to the query at all")
	ix.Add("filler", "unrelated")
	eq(t, q(t, ix, "search"), []string{"short", "long"})
}

func TestTiesAreBrokenByDocumentID(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	for _, id := range []string{"c", "a", "b"} {
		ix.Add(id, "same text")
	}
	eq(t, q(t, ix, "same"), []string{"a", "b", "c"})
}

func TestLimitIsHonoredAndValidated(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	for i := 0; i < 30; i++ {
		ix.Add(fmt.Sprintf("d%02d", i), "common word")
	}
	eq(t, len(search(t, ix, "common")), 10)
	eq(t, len(search(t, ix, "common", WithLimit(3))), 3)
	eq(t, len(search(t, ix, "common", WithLimit(100))), 30)
	for _, bad := range []int{0, -1} {
		if _, err := ix.Search("common", WithLimit(bad)); !errors.Is(err, ErrInvalidLimit) {
			t.Fatalf("limit %d: err = %v", bad, err)
		}
	}
}

func TestQueriesAreAnalyzedLikeDocuments(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	ix.Add("fr", "L'ÉCOLE est fermée")
	ix.Add("en", "The School is open")
	eq(t, q(t, ix, "école"), []string{"fr"})
	eq(t, q(t, ix, "ÉCOLE!!!"), []string{"fr"})
	eq(t, q(t, ix, "SCHOOL"), []string{"en"})
	for _, query := range []string{"the", "", "   ", "zzz-unknown"} {
		eq(t, q(t, ix, query), []string{}, query)
	}
}

// ------------------------------------------------------------------ query language

func TestRequiredTerms(t *testing.T) {
	defer guard(t)
	ix := corpus()
	eq(t, sorted(q(t, ix, "+quick +fox")), []string{"d1", "d3"})
	eq(t, q(t, ix, "+lazy fox"), []string{"d2"})
	eq(t, q(t, ix, "+quick +lazy"), []string{})
	eq(t, q(t, ix, "+nothing quick"), []string{})
}

func TestExcludedTermsAndPhrases(t *testing.T) {
	defer guard(t)
	ix := corpus()
	eq(t, q(t, ix, "quick -brown"), []string{"d3"})
	eq(t, q(t, ix, "quick fox -jumps"), []string{"d1"})
	eq(t, q(t, ix, "-brown"), []string{})
	eq(t, q(t, ix, "-brown -lazy"), []string{})
	eq(t, sorted(q(t, ix, `fox -"lazy dog"`)), []string{"d1", "d3"})
	eq(t, q(t, ix, `fox -"quick brown"`), []string{"d3"})
}

func TestPhrasesNeedAdjacencyAndOrder(t *testing.T) {
	defer guard(t)
	ix := corpus()
	eq(t, q(t, ix, `"quick brown"`), []string{"d1"})
	eq(t, q(t, ix, `"brown quick"`), []string{})
	eq(t, q(t, ix, `"quick fox"`), []string{"d3"})
	eq(t, q(t, ix, `"quick quick"`), []string{"d3"})
	eq(t, q(t, ix, `"brown fox jumps"`), []string{})
}

func TestPhrasesSeeThroughStopWords(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	ix.Add("a", "a masterpiece of the state of the art design")
	ix.Add("b", "art of the state")
	ix.Add("c", "state art")
	ix.Add("d", "state-of-the-art engine")
	eq(t, sorted(q(t, ix, `"state of the art"`)), []string{"a", "d"})
	eq(t, sorted(q(t, ix, "state-of-the-art")), []string{"a", "d"})
	eq(t, q(t, ix, `"state art"`), []string{"c"})
}

func TestPhraseScoringUsesPhraseFrequency(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	ix.Add("once", "big red car and some other words around it")
	ix.Add("twice", "big red car and another big red car")
	ix.Add("none", "red big car")
	r := search(t, ix, `"big red"`)
	eq(t, ids(r), []string{"twice", "once"})
	if want := bm25(3, 2, 2, 7, float64(7+7+3)/3); !near(r[0].Score, want) {
		t.Fatalf("%v vs %v", r[0].Score, want)
	}
}

func TestRequiredAndExcludedPhrases(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	ix.Add("1", "machine learning is fun")
	ix.Add("2", "learning machine tools")
	ix.Add("3", "machine learning and deep learning")
	eq(t, sorted(q(t, ix, `+"machine learning"`)), []string{"1", "3"})
	eq(t, q(t, ix, `learning -"machine learning"`), []string{"2"})
}

func TestStopWordOnlyClausesAreIgnored(t *testing.T) {
	defer guard(t)
	ix := corpus()
	eq(t, q(t, ix, "the quick"), q(t, ix, "quick"))
	eq(t, q(t, ix, "+the quick"), q(t, ix, "quick"))
	eq(t, q(t, ix, "-the"), []string{})
}

func TestRepeatedQueryTermDoesNotDoubleItsWeight(t *testing.T) {
	defer guard(t)
	ix := corpus()
	scores := func(query string) []float64 {
		out := []float64{}
		for _, r := range search(t, ix, query) {
			out = append(out, r.Score)
		}
		return out
	}
	eq(t, scores("quick quick"), scores("quick"))
}

func TestUnclosedQuoteIsAnOrdinaryChunk(t *testing.T) {
	defer guard(t)
	ix := corpus()
	eq(t, q(t, ix, `"quick brown`), q(t, ix, "quick brown"))
}

// ------------------------------------------------------------------ snippets

func snippet(t *testing.T, ix *Index, query string) string {
	t.Helper()
	r := search(t, ix, query, WithSnippets())
	if len(r) == 0 {
		t.Fatalf("no hits for %q", query)
	}
	return r[0].Snippet
}

func TestSnippetsHighlightAndKeepSpelling(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	ix.Add("x", "The Quick brown fox over the lazy dog")
	eq(t, snippet(t, ix, "quick lazy"), "The <b>Quick</b> brown fox over the <b>lazy</b> dog")
}

func TestSnippetsWindowAroundFirstMatch(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	text := strings.Repeat("lorem ipsum dolor sit amet ", 6) + "NEEDLE " + strings.Repeat("consectetur adipiscing elit ", 6)
	ix.Add("x", text)
	s := snippet(t, ix, "needle")
	if !strings.HasPrefix(s, "…") || !strings.HasSuffix(s, "…") {
		t.Fatalf("missing ellipses: %q", s)
	}
	if !strings.Contains(s, "<b>NEEDLE</b>") {
		t.Fatalf("no highlight: %q", s)
	}
	plain := strings.NewReplacer("…", "", "<b>", "", "</b>", "").Replace(s)
	if n := len([]rune(plain)); n > 30+6+30 {
		t.Fatalf("window of %d characters", n)
	}
	if !strings.Contains(text, plain) {
		t.Fatalf("window %q is not part of the text", plain)
	}
}

func TestSnippetWindowCountsCharactersNotBytes(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	text := strings.Repeat("é", 40) + " needle " + strings.Repeat("é", 40)
	ix.Add("x", text)
	s := snippet(t, ix, "needle")
	plain := strings.NewReplacer("…", "", "<b>", "", "</b>", "").Replace(s)
	eq(t, len([]rune(plain)), 30+6+30)
}

func TestSnippetsEscapeHTML(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	ix.Add("x", `<script>alert("x")</script> & search me`)
	s := snippet(t, ix, "search")
	if strings.Contains(s, "<script>") {
		t.Fatalf("not escaped: %q", s)
	}
	eq(t, s, "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; <b>search</b> me")
}

func TestApostrophesAreEscaped(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	ix.Add("x", "it's a search")
	eq(t, snippet(t, ix, "search"), "it&#39;s a <b>search</b>")
}

func TestShortDocumentHasNoEllipsisAndSnippetsAreOptional(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	ix.Add("x", "needle in a haystack")
	eq(t, snippet(t, ix, "needle"), "<b>needle</b> in a haystack")
	eq(t, search(t, ix, "needle")[0].Snippet, "")
}

// ------------------------------------------------------------------ suggest, serialization, scale

func TestSuggest(t *testing.T) {
	defer guard(t)
	ix := newIndex()
	ix.Add("1", "search engine searching")
	ix.Add("2", "search sea seashell")
	ix.Add("3", "seal search")
	eq(t, ix.Suggest("sea", 5), []string{"search", "sea", "seal", "searching", "seashell"})
	eq(t, ix.Suggest("sea", 2), []string{"search", "sea"})
	eq(t, ix.Suggest("SEAL", 5), []string{"seal"})
	eq(t, ix.Suggest("xyz", 5), []string{})
}

func TestSerializeRoundTrip(t *testing.T) {
	defer guard(t)
	ix := NewIndex(Params{K1: 1.5, B: 0.5})
	ix.Add("a", "Persistent indexes are useful")
	ix.Add("b", "Indexes persist on disk")
	ix.Add("c", "unrelated")
	data, err := ix.Serialize()
	if err != nil {
		t.Fatal(err)
	}
	restored, err := LoadIndex(data)
	if err != nil {
		t.Fatal(err)
	}
	for _, query := range []string{"indexes", `"persistent indexes"`, "+disk indexes", "useful -disk"} {
		eq(t, search(t, restored, query), search(t, ix, query), query)
	}
	eq(t, restored.Stats(), ix.Stats())
	if _, err := LoadIndex("not json"); err == nil {
		t.Fatal("LoadIndex must reject invalid JSON")
	}
}

func TestPerformance5000DocumentsAnd200Queries(t *testing.T) {
	defer guard(t)
	words := make([]string, 800)
	for i := range words {
		words[i] = fmt.Sprintf("w%dx", (i*7919)%800)
	}
	seed := uint64(1)
	rand := func() float64 {
		seed = (seed*1103515245 + 12345) & 0x7fffffff
		return float64(seed) / float64(0x7fffffff)
	}
	ix := newIndex()
	start := time.Now()
	for d := 0; d < 5000; d++ {
		parts := make([]string, 40)
		for i := range parts {
			r := rand()
			parts[i] = words[int(r*r*float64(len(words)))]
		}
		ix.Add(fmt.Sprintf("doc%d", d), strings.Join(parts, " "))
	}
	hits := 0
	for i := 0; i < 200; i++ {
		query := fmt.Sprintf(`%s %s "%s %s"`, words[int(rand()*800)], words[int(rand()*800)], words[int(rand()*50)], words[int(rand()*50)])
		hits += len(search(t, ix, query))
	}
	if hits == 0 {
		t.Fatal("no hits")
	}
	if elapsed := time.Since(start); elapsed > 4*time.Second {
		t.Fatalf("took %v", elapsed)
	}
}
