package lesson

import (
	"errors"
	"fmt"
)

// ErrInvalidCodePoint is returned (wrapped) by Encode for values that are not
// Unicode scalar values.
var ErrInvalidCodePoint = errors.New("not a Unicode scalar value")

// DecodeError reports an ill-formed sequence in fatal mode. Offset is the byte
// offset, counted from the start of the stream, of the first byte of the
// maximal subpart.
type DecodeError struct{ Offset int }

func (e *DecodeError) Error() string { return fmt.Sprintf("invalid UTF-8 at byte %d", e.Offset) }

// Encode returns the UTF-8 bytes of codePoints.
func Encode(codePoints []rune) ([]byte, error) {
	panic("TODO: Encode")
}

// Decoder is an incremental UTF-8 decoder.
type Decoder struct {
	// add your state here
}

// NewDecoder returns a decoder. In fatal mode it returns a *DecodeError
// instead of emitting U+FFFD.
func NewDecoder(fatal bool) *Decoder {
	panic("TODO: NewDecoder")
}

// Write returns the code points completed by chunk.
func (d *Decoder) Write(chunk []byte) ([]rune, error) {
	panic("TODO: Write")
}

// End flushes a truncated sequence.
func (d *Decoder) End() ([]rune, error) {
	panic("TODO: End")
}

// Decode decodes all of data.
func Decode(data []byte, fatal bool) ([]rune, error) {
	panic("TODO: Decode")
}
