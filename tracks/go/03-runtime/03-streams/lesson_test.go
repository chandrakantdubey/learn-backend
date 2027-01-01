package lesson

import (
	"errors"
	"reflect"
	"testing"
)

func feed(t *testing.T, s *LineSplitter, chunk string) []string {
	t.Helper()
	got, err := s.Feed([]byte(chunk))
	if err != nil {
		t.Fatal(err)
	}
	return got
}

func TestLinesAcrossChunks(t *testing.T) {
	s := NewLineSplitter(0)
	if got := feed(t, s, "hel"); len(got) != 0 {
		t.Fatalf("got %v", got)
	}
	if got := feed(t, s, "lo\nwor"); !reflect.DeepEqual(got, []string{"hello"}) {
		t.Fatalf("got %v", got)
	}
	if got := feed(t, s, "ld\n\nlast"); !reflect.DeepEqual(got, []string{"world", ""}) {
		t.Fatalf("got %v", got)
	}
	if rest, ok := s.Flush(); !ok || rest != "last" {
		t.Fatalf("rest=%q ok=%v", rest, ok)
	}
	if _, ok := s.Flush(); ok {
		t.Fatal("second flush must be empty")
	}
}

func TestCRLF(t *testing.T) {
	if got := feed(t, NewLineSplitter(0), "a\r\nb\r\n\r\n"); !reflect.DeepEqual(got, []string{"a", "b", ""}) {
		t.Fatalf("got %q", got)
	}
}

func TestLoneCRInTheMiddleIsKept(t *testing.T) {
	if got := feed(t, NewLineSplitter(0), "a\rb\n"); !reflect.DeepEqual(got, []string{"a\rb"}) {
		t.Fatalf("got %q", got)
	}
}

func TestMultibyteCharacterSplitAcrossChunks(t *testing.T) {
	data := []byte("héllo wörld ✓\n")
	s := NewLineSplitter(0)
	var out []string
	for i := range data {
		got, err := s.Feed(data[i : i+1])
		if err != nil {
			t.Fatal(err)
		}
		out = append(out, got...)
	}
	if !reflect.DeepEqual(out, []string{"héllo wörld ✓"}) {
		t.Fatalf("out=%q", out)
	}
}

func TestInvalidUTF8IsReplaced(t *testing.T) {
	if got := feed(t, NewLineSplitter(0), "a\xffb\n"); !reflect.DeepEqual(got, []string{"a\ufffdb"}) {
		t.Fatalf("got %q", got)
	}
}

func TestUnfinishedLineOverTheLimitErrors(t *testing.T) {
	s := NewLineSplitter(5)
	feed(t, s, "12345")
	if _, err := s.Feed([]byte("6")); !errors.Is(err, ErrLineTooLong) {
		t.Fatalf("err=%v", err)
	}
}

func TestLimitAppliesToUnfinishedLineOnly(t *testing.T) {
	if got := feed(t, NewLineSplitter(5), "123456789\n"); !reflect.DeepEqual(got, []string{"123456789"}) {
		t.Fatalf("got %q", got)
	}
}
