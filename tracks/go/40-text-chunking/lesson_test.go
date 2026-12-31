package lesson

import (
	"errors"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

func words(n int) string {
	w := make([]string, n)
	for i := range w {
		w[i] = fmt.Sprintf("w%d", i)
	}
	return strings.Join(w, " ")
}

func spans(chunks []Chunk) [][2]int {
	out := [][2]int{}
	for _, c := range chunks {
		out = append(out, [2]int{c.Start, c.End})
	}
	return out
}

func TestPlainChunks(t *testing.T) {
	got, err := ChunkText(words(10), 4, 0)
	want := []Chunk{{"w0 w1 w2 w3", 0, 4}, {"w4 w5 w6 w7", 4, 8}, {"w8 w9", 8, 10}}
	if err != nil || !reflect.DeepEqual(got, want) {
		t.Fatalf("got=%v err=%v", got, err)
	}
}

func TestOverlap(t *testing.T) {
	got, _ := ChunkText(words(10), 4, 2)
	if !reflect.DeepEqual(spans(got), [][2]int{{0, 4}, {2, 6}, {4, 8}, {6, 10}}) || got[1].Text != "w2 w3 w4 w5" {
		t.Fatalf("got=%v", got)
	}
}

func TestLastChunkIsNotARepeat(t *testing.T) {
	got, _ := ChunkText(words(8), 4, 2)
	if !reflect.DeepEqual(spans(got), [][2]int{{0, 4}, {2, 6}, {4, 8}}) {
		t.Fatalf("got=%v", spans(got))
	}
}

func TestShortAndEmptyInput(t *testing.T) {
	for _, in := range []string{"", "  \n\t "} {
		if got, _ := ChunkText(in, 3, 0); got == nil || len(got) != 0 {
			t.Fatalf("%q: got %#v", in, got)
		}
	}
	got, _ := ChunkText("one two", 5, 1)
	if !reflect.DeepEqual(got, []Chunk{{"one two", 0, 2}}) {
		t.Fatalf("got=%v", got)
	}
	if got, _ := ChunkText(words(4), 4, 0); len(got) != 1 {
		t.Fatalf("got=%v", got)
	}
}

func TestWhitespaceIsNormalized(t *testing.T) {
	got, _ := ChunkText("a   b\n\nc\td", 10, 0)
	if got[0].Text != "a b c d" {
		t.Fatalf("got=%q", got[0].Text)
	}
}

func TestEveryWordIsCovered(t *testing.T) {
	for _, c := range [][3]int{{37, 5, 0}, {37, 5, 4}, {100, 7, 3}, {1, 1, 0}} {
		covered := map[int]bool{}
		chunks, _ := ChunkText(words(c[0]), c[1], c[2])
		for _, ch := range chunks {
			for i := ch.Start; i < ch.End; i++ {
				covered[i] = true
			}
		}
		if len(covered) != c[0] {
			t.Fatalf("%v: covered %d", c, len(covered))
		}
	}
}

func TestInvalidOptions(t *testing.T) {
	for _, c := range [][2]int{{0, 0}, {-1, 0}, {4, 4}, {4, -1}} {
		if _, err := ChunkText("a b c", c[0], c[1]); !errors.Is(err, ErrInvalidOptions) {
			t.Fatalf("%v: err=%v", c, err)
		}
	}
}
