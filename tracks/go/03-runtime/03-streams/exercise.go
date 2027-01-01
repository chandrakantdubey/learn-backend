package lesson

import "errors"

var ErrLineTooLong = errors.New("line too long")

type LineSplitter struct {
	// add fields
}

func NewLineSplitter(maxLength int) *LineSplitter { panic("TODO: NewLineSplitter") }

func (s *LineSplitter) Feed(chunk []byte) ([]string, error) { panic("TODO: Feed") }

func (s *LineSplitter) Flush() (string, bool) { panic("TODO: Flush") }
