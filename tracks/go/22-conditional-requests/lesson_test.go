package lesson

import "testing"

func TestETagFormat(t *testing.T) {
	if got := MakeETag([]byte("hello")); got != `"2cf24dba5fb0a30e"` {
		t.Fatalf("got %s", got)
	}
	if MakeETag([]byte("hello")) == MakeETag([]byte("hello!")) {
		t.Fatal("different bodies need different etags")
	}
}

func TestHTTPDate(t *testing.T) {
	if got := FormatHTTPDate(784111777); got != "Sun, 06 Nov 1994 08:49:37 GMT" {
		t.Fatalf("got %s", got)
	}
}

func TestIfNoneMatch(t *testing.T) {
	cases := []struct {
		header string
		want   int
	}{
		{`"abc"`, 304}, {`"x", "abc"`, 304}, {`W/"abc"`, 304}, {"*", 304}, {`"other"`, 200},
	}
	for _, c := range cases {
		if got := ConditionalStatus(map[string]string{"if-none-match": c.header}, `"abc"`, 0); got != c.want {
			t.Fatalf("%s: got %d want %d", c.header, got, c.want)
		}
	}
}

func TestWeakServerTagMatchesStrongClientTag(t *testing.T) {
	if got := ConditionalStatus(map[string]string{"if-none-match": `"abc"`}, `W/"abc"`, 0); got != 304 {
		t.Fatalf("got %d", got)
	}
}

func TestIfModifiedSince(t *testing.T) {
	h := map[string]string{"if-modified-since": FormatHTTPDate(1000)}
	for lm, want := range map[int64]int{1000: 304, 999: 304, 1001: 200} {
		if got := ConditionalStatus(h, `"a"`, lm); got != want {
			t.Fatalf("lastModified %d: got %d want %d", lm, got, want)
		}
	}
}

func TestIfNoneMatchWinsOverIfModifiedSince(t *testing.T) {
	h := map[string]string{"if-none-match": `"nope"`, "if-modified-since": FormatHTTPDate(5000)}
	if got := ConditionalStatus(h, `"abc"`, 10); got != 200 {
		t.Fatalf("got %d", got)
	}
}

func TestBadDateAndNoHeaders(t *testing.T) {
	if got := ConditionalStatus(map[string]string{"if-modified-since": "yesterday-ish"}, `"a"`, 0); got != 200 {
		t.Fatalf("got %d", got)
	}
	if got := ConditionalStatus(map[string]string{}, `"a"`, 0); got != 200 {
		t.Fatalf("got %d", got)
	}
}
