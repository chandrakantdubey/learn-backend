package lesson

import (
	"bytes"
	"errors"
	"reflect"
	"testing"
)

func TestEncode(t *testing.T) {
	if got := EncodeFrame([]byte("hello")); !bytes.Equal(got, []byte("\x00\x00\x00\x05hello")) {
		t.Fatalf("got %q", got)
	}
	if got := EncodeFrame(nil); !bytes.Equal(got, []byte{0, 0, 0, 0}) {
		t.Fatalf("got %q", got)
	}
}

func TestRoundTripAndGluedFrames(t *testing.T) {
	d := NewDecoder(0)
	data := append(append(EncodeFrame([]byte("a")), EncodeFrame(nil)...), EncodeFrame([]byte("ccc"))...)
	got, err := d.Feed(data)
	want := [][]byte{[]byte("a"), {}, []byte("ccc")}
	if err != nil || !reflect.DeepEqual(got, want) {
		t.Fatalf("got=%q err=%v", got, err)
	}
}

func TestOneByteAtATime(t *testing.T) {
	d := NewDecoder(0)
	data := append(EncodeFrame([]byte("hello")), EncodeFrame([]byte("world!"))...)
	var out []string
	for i := range data {
		frames, err := d.Feed(data[i : i+1])
		if err != nil {
			t.Fatal(err)
		}
		for _, f := range frames {
			out = append(out, string(f))
		}
	}
	if !reflect.DeepEqual(out, []string{"hello", "world!"}) {
		t.Fatalf("out=%v", out)
	}
}

func TestPartialFrameWaits(t *testing.T) {
	d := NewDecoder(0)
	frame := EncodeFrame([]byte("payload"))
	if got, _ := d.Feed(frame[:6]); len(got) != 0 {
		t.Fatalf("got %q", got)
	}
	got, _ := d.Feed(frame[6:])
	if len(got) != 1 || string(got[0]) != "payload" {
		t.Fatalf("got %q", got)
	}
}

func TestOversizedRejectedFromHeaderAlone(t *testing.T) {
	d := NewDecoder(10)
	if _, err := d.Feed([]byte{0, 0, 0, 11}); !errors.Is(err, ErrFrameTooLarge) {
		t.Fatalf("err=%v", err)
	}
	got, err := NewDecoder(10).Feed(EncodeFrame(bytes.Repeat([]byte("x"), 10)))
	if err != nil || len(got) != 1 {
		t.Fatalf("got=%q err=%v", got, err)
	}
}

func TestPayloadsDoNotAliasTheBuffer(t *testing.T) {
	d := NewDecoder(0)
	first, _ := d.Feed(EncodeFrame([]byte("one")))
	d.Feed(EncodeFrame([]byte("two")))
	if string(first[0]) != "one" {
		t.Fatalf("payload was overwritten: %q", first[0])
	}
}
