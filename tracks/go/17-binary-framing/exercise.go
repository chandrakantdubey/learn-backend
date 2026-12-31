package lesson

import "errors"

var ErrFrameTooLarge = errors.New("frame too large")

type Decoder struct {
	// add fields
}

func EncodeFrame(payload []byte) []byte { panic("TODO: EncodeFrame") }

func NewDecoder(maxSize int) *Decoder { panic("TODO: NewDecoder") }

func (d *Decoder) Feed(data []byte) ([][]byte, error) { panic("TODO: Feed") }
