package lesson

import "errors"

var ErrInvalidOptions = errors.New("invalid chunk options")

type Chunk struct {
	Text       string
	Start, End int
}

func ChunkText(text string, size, overlap int) ([]Chunk, error) { panic("TODO: ChunkText") }
