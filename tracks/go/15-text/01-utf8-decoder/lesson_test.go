package lesson

import (
	"bytes"
	"errors"
	"fmt"
	"math/rand"
	"reflect"
	"strings"
	"testing"
	"unicode/utf8"
)

const F = 0xFFFD

func hx(t *testing.T, s string) []byte {
	t.Helper()
	var out []byte
	for _, f := range strings.Fields(s) {
		var b byte
		if _, err := fmt.Sscanf(f, "%x", &b); err != nil {
			t.Fatal(err)
		}
		out = append(out, b)
	}
	return out
}

type vector struct {
	name     string
	bytes    string
	expected []rune
	offset   int // offset of the first error, -1 when valid
}

var vectors = []vector{
	{"empty", "", nil, -1},
	{"ascii", "48 69", []rune{0x48, 0x69}, -1},
	{"nul and DEL", "00 7f", []rune{0, 0x7F}, -1},
	{"two bytes", "c2 a2", []rune{0xA2}, -1},
	{"three bytes", "e2 82 ac", []rune{0x20AC}, -1},
	{"four bytes", "f0 9f 98 80", []rune{0x1F600}, -1},
	{"U+FEFF is kept", "ef bb bf 41", []rune{0xFEFF, 0x41}, -1},
	{"largest scalar", "f4 8f bf bf", []rune{0x10FFFF}, -1},
	{"U+D7FF and U+E000", "ed 9f bf ee 80 80", []rune{0xD7FF, 0xE000}, -1},
	{"lone continuation", "80", []rune{F}, 0},
	{"continuation after ascii", "61 bf 62", []rune{0x61, F, 0x62}, 1},
	{"0xC0 is never valid", "c0 80", []rune{F, F}, 0},
	{"0xC1 is never valid", "c1 bf", []rune{F, F}, 0},
	{"overlong 3 bytes", "e0 80 80", []rune{F, F, F}, 0},
	{"overlong 3 bytes, second byte 0x9f", "e0 9f bf", []rune{F, F, F}, 0},
	{"overlong 4 bytes", "f0 80 80 80", []rune{F, F, F, F}, 0},
	{"overlong 4 bytes, second byte 0x8f", "f0 8f bf bf", []rune{F, F, F, F}, 0},
	{"surrogate U+D800", "ed a0 80", []rune{F, F, F}, 0},
	{"surrogate U+DFFF", "ed bf bf", []rune{F, F, F}, 0},
	{"above U+10FFFF, F4 90", "f4 90 80 80", []rune{F, F, F, F}, 0},
	{"0xF5 is never valid", "f5 80 80 80", []rune{F, F, F, F}, 0},
	{"0xF8", "f8 88 80 80 80", []rune{F, F, F, F, F}, 0},
	{"0xFF", "61 ff 62", []rune{0x61, F, 0x62}, 1},
	{"truncated 2-byte at end", "41 c3", []rune{0x41, F}, 1},
	{"truncated 3-byte at end keeps one error", "41 e2 82", []rune{0x41, F}, 1},
	{"truncated 4-byte at end keeps one error", "f0 9f 98", []rune{F}, 0},
	{"truncated 3-byte before ascii", "e2 82 41", []rune{F, 0x41}, 0},
	{"truncated 3-byte before a lead byte", "e2 82 c3 a9", []rune{F, 0xE9}, 0},
	{"truncated then bad continuation", "e2 28 a1", []rune{F, 0x28, F}, 0},
	{"E0 A0 is the smallest 3-byte", "e0 a0 80", []rune{0x800}, -1},
	{"F0 90 is the smallest 4-byte", "f0 90 80 80", []rune{0x10000}, -1},
	{"valid after an error", "ff e2 82 ac", []rune{F, 0x20AC}, 0},
}

func decodeChunks(t *testing.T, chunks ...[]byte) []rune {
	t.Helper()
	d := NewDecoder(false)
	var out []rune
	for _, c := range chunks {
		r, err := d.Write(c)
		if err != nil {
			t.Fatal(err)
		}
		out = append(out, r...)
	}
	r, err := d.End()
	if err != nil {
		t.Fatal(err)
	}
	return append(out, r...)
}

func TestVectorsWithReplacement(t *testing.T) {
	for _, v := range vectors {
		got, err := Decode(hx(t, v.bytes), false)
		if err != nil {
			t.Fatalf("%s: %v", v.name, err)
		}
		if !reflect.DeepEqual(got, v.expected) && !(len(got) == 0 && len(v.expected) == 0) {
			t.Errorf("%s: got %U want %U", v.name, got, v.expected)
		}
	}
}

func TestFatalModeReportsOffset(t *testing.T) {
	for _, v := range vectors {
		got, err := Decode(hx(t, v.bytes), true)
		if v.offset < 0 {
			if err != nil || (len(got) != len(v.expected)) {
				t.Errorf("%s: got %U, %v", v.name, got, err)
			}
			continue
		}
		var de *DecodeError
		if !errors.As(err, &de) || de.Offset != v.offset {
			t.Errorf("%s: err = %v, want offset %d", v.name, err, v.offset)
		}
	}
}

func TestFatalOffsetsCountBytesAcrossChunks(t *testing.T) {
	d := NewDecoder(true)
	got, err := d.Write(hx(t, "41 42 e2"))
	if err != nil || !reflect.DeepEqual(got, []rune{0x41, 0x42}) {
		t.Fatalf("got %U, %v", got, err)
	}
	got, err = d.Write(hx(t, "82 41"))
	var de *DecodeError
	if !errors.As(err, &de) || de.Offset != 2 || len(got) != 0 {
		t.Fatalf("got %U, %v", got, err)
	}
}

func TestFatalWriteReturnsCodePointsBeforeTheError(t *testing.T) {
	got, err := NewDecoder(true).Write(hx(t, "41 e2 41"))
	var de *DecodeError
	if !errors.As(err, &de) || de.Offset != 1 || !reflect.DeepEqual(got, []rune{0x41}) {
		t.Fatalf("got %U, %v", got, err)
	}
}

func TestFatalEndReportsTruncatedSequence(t *testing.T) {
	d := NewDecoder(true)
	if _, err := d.Write(hx(t, "41 42 43 f0 9f")); err != nil {
		t.Fatal(err)
	}
	_, err := d.End()
	var de *DecodeError
	if !errors.As(err, &de) || de.Offset != 3 {
		t.Fatalf("err = %v", err)
	}
}

func TestReusableAfterErrorAndEnd(t *testing.T) {
	d := NewDecoder(true)
	if _, err := d.Write(hx(t, "ff")); err == nil {
		t.Fatal("want error")
	}
	if got, err := d.Write(hx(t, "41")); err != nil || !reflect.DeepEqual(got, []rune{0x41}) {
		t.Fatalf("got %U, %v", got, err)
	}
	_, err := d.Write(hx(t, "c3 41"))
	var de *DecodeError
	if !errors.As(err, &de) || de.Offset != 1 {
		t.Fatalf("err = %v", err)
	}

	r := NewDecoder(false)
	expect := func(got []rune, err error, want []rune) {
		t.Helper()
		if err != nil || (len(got) != len(want)) || (len(want) > 0 && !reflect.DeepEqual(got, want)) {
			t.Fatalf("got %U, %v want %U", got, err, want)
		}
	}
	got, err := r.Write(hx(t, "e2 82"))
	expect(got, err, nil)
	got, err = r.End()
	expect(got, err, []rune{F})
	got, err = r.End()
	expect(got, err, nil)
	got, err = r.Write(hx(t, "ac"))
	expect(got, err, []rune{F})
	got, err = r.End()
	expect(got, err, nil)
}

func TestCodePointsAreEmittedAsSoonAsComplete(t *testing.T) {
	d := NewDecoder(false)
	steps := []struct {
		in   string
		want []rune
	}{
		{"f0", nil}, {"9f", nil}, {"98", nil}, {"80 41", []rune{0x1F600, 0x41}},
		{"e2 82", nil}, {"ac", []rune{0x20AC}}, {"", nil},
	}
	for _, s := range steps {
		got, err := d.Write(hx(t, s.in))
		if err != nil || len(got) != len(s.want) || (len(s.want) > 0 && !reflect.DeepEqual(got, s.want)) {
			t.Fatalf("write %q: got %U, %v want %U", s.in, got, err, s.want)
		}
	}
	if got, err := d.End(); err != nil || len(got) != 0 {
		t.Fatalf("end: %U, %v", got, err)
	}
}

func TestInvalidByteEndsPendingSequenceAndIsReadAgain(t *testing.T) {
	d := NewDecoder(false)
	if got, _ := d.Write(hx(t, "e2 82")); len(got) != 0 {
		t.Fatalf("got %U", got)
	}
	if got, _ := d.Write(hx(t, "c3")); !reflect.DeepEqual(got, []rune{F}) {
		t.Fatalf("got %U", got)
	}
	if got, _ := d.Write(hx(t, "a9")); !reflect.DeepEqual(got, []rune{0xE9}) {
		t.Fatalf("got %U", got)
	}
}

func TestEverySplitOfEveryVector(t *testing.T) {
	for _, v := range vectors {
		data := hx(t, v.bytes)
		for i := 0; i <= len(data); i++ {
			for j := i; j <= len(data); j++ {
				got := decodeChunks(t, data[:i], data[i:j], data[j:])
				if len(got) != len(v.expected) || (len(got) > 0 && !reflect.DeepEqual(got, v.expected)) {
					t.Fatalf("%s split %d,%d: got %U want %U", v.name, i, j, got, v.expected)
				}
			}
		}
	}
}

func TestEncodeLengths(t *testing.T) {
	cases := []struct {
		in   []rune
		want []byte
	}{
		{[]rune{0x24}, []byte{0x24}},
		{[]rune{0x7F, 0x80}, []byte{0x7F, 0xC2, 0x80}},
		{[]rune{0x7FF, 0x800}, []byte{0xDF, 0xBF, 0xE0, 0xA0, 0x80}},
		{[]rune{0xD7FF, 0xE000, 0xFFFF}, []byte{0xED, 0x9F, 0xBF, 0xEE, 0x80, 0x80, 0xEF, 0xBF, 0xBF}},
		{[]rune{0x10000, 0x10FFFF}, []byte{0xF0, 0x90, 0x80, 0x80, 0xF4, 0x8F, 0xBF, 0xBF}},
	}
	for _, c := range cases {
		got, err := Encode(c.in)
		if err != nil || !bytes.Equal(got, c.want) {
			t.Errorf("Encode(%U) = % x, %v; want % x", c.in, got, err, c.want)
		}
	}
	if got, err := Encode(nil); err != nil || len(got) != 0 {
		t.Errorf("Encode(nil) = %v, %v", got, err)
	}
}

func TestEncodeRejectsNonScalarValues(t *testing.T) {
	for _, bad := range []rune{-1, 0xD800, 0xDBFF, 0xDC00, 0xDFFF, 0x110000, 0x7FFFFFFF} {
		got, err := Encode([]rune{0x41, bad})
		if !errors.Is(err, ErrInvalidCodePoint) || got != nil {
			t.Errorf("Encode(%#x) = %v, %v", bad, got, err)
		}
	}
}

func TestEncodeMatchesBuiltin(t *testing.T) {
	for cp := rune(0); cp <= 0x10FFFF; cp++ {
		if cp >= 0xD800 && cp <= 0xDFFF {
			continue
		}
		if cp >= 0x3000 && cp%7 != 0 {
			continue
		}
		got, err := Encode([]rune{cp})
		if err != nil || string(got) != string(cp) {
			t.Fatalf("U+%04X: % x, %v", cp, got, err)
		}
	}
	text := "a\u00e9\u20ac\U0001f600z"
	got, err := Encode([]rune(text))
	if err != nil || string(got) != text {
		t.Fatalf("% x, %v", got, err)
	}
}

var interesting = []byte{0x00, 0x41, 0x7F, 0x80, 0x8F, 0x90, 0x9F, 0xA0, 0xBF, 0xC0, 0xC1, 0xC2, 0xDF, 0xE0, 0xE1, 0xEC,
	0xED, 0xEE, 0xEF, 0xF0, 0xF1, 0xF3, 0xF4, 0xF5, 0xF8, 0xFF}

func randomBytes(r *rand.Rand) []byte {
	out := make([]byte, r.Intn(12))
	for i := range out {
		if r.Float64() < 0.8 {
			out[i] = interesting[r.Intn(len(interesting))]
		} else {
			out[i] = byte(r.Intn(256))
		}
	}
	return out
}

// Go's own conversion emits one U+FFFD per invalid byte, not per maximal
// subpart, so only validity and valid input are compared with it.
func TestAgreesWithBuiltinOnValidity(t *testing.T) {
	r := rand.New(rand.NewSource(42))
	for n := 0; n < 4000; n++ {
		data := randomBytes(r)

		got, err := Decode(data, true)
		if utf8.Valid(data) {
			if err != nil || string(got) != string(data) && !(len(got) == 0 && len(data) == 0) {
				t.Fatalf("% x: got %U, %v", data, got, err)
			}
			if string(runesToBytes(t, got)) != string(data) {
				t.Fatalf("round trip failed for % x", data)
			}
		} else {
			var de *DecodeError
			if !errors.As(err, &de) {
				t.Fatalf("% x: want *DecodeError, got %v", data, err)
			}
			// Everything before the reported offset is valid UTF-8.
			if !utf8.Valid(data[:de.Offset]) {
				t.Fatalf("% x: offset %d is too late", data, de.Offset)
			}
		}

		// Replacement output is always encodable and re-decodes without errors.
		repl, err := Decode(data, false)
		if err != nil {
			t.Fatal(err)
		}
		fixed, err := Encode(repl)
		if err != nil || !utf8.Valid(fixed) {
			t.Fatalf("% x: replacement output invalid: % x, %v", data, fixed, err)
		}
		if _, err := Decode(fixed, true); err != nil {
			t.Fatalf("% x: %v", data, err)
		}

		// Random chunking gives the same result as decoding in one piece.
		d := NewDecoder(false)
		var chunked []rune
		for i := 0; i < len(data); {
			size := 1 + r.Intn(3)
			end := min(i+size, len(data))
			part, _ := d.Write(data[i:end])
			chunked = append(chunked, part...)
			i = end
		}
		tail, _ := d.End()
		chunked = append(chunked, tail...)
		if len(chunked) != len(repl) || (len(repl) > 0 && !reflect.DeepEqual(chunked, repl)) {
			t.Fatalf("% x: chunked %U != whole %U", data, chunked, repl)
		}
	}
}

func runesToBytes(t *testing.T, rs []rune) []byte {
	t.Helper()
	b, err := Encode(rs)
	if err != nil {
		t.Fatal(err)
	}
	return b
}

func TestValidTextMatchesBuiltin(t *testing.T) {
	text := "Hello, \u00e9\u4e16\u754c \U0001f600\U0010ffff"
	got, err := Decode([]byte(text), false)
	if err != nil || string(got) != text {
		t.Fatalf("%U, %v", got, err)
	}
}
