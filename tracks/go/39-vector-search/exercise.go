package lesson

import "errors"

var ErrDimension = errors.New("dimension mismatch")

type Hit struct {
	ID       string
	Score    float64
	Metadata map[string]any
}

type Index struct {
	// add fields
}

func CosineSimilarity(a, b []float64) (float64, error) { panic("TODO: CosineSimilarity") }

func NewIndex(dimensions int) *Index { panic("TODO: NewIndex") }

func (ix *Index) Add(id string, vector []float64, metadata map[string]any) error { panic("TODO: Add") }

func (ix *Index) Remove(id string) bool { panic("TODO: Remove") }

func (ix *Index) Size() int { panic("TODO: Size") }

func (ix *Index) Search(query []float64, k int, filter func(map[string]any) bool) ([]Hit, error) {
	panic("TODO: Search")
}
