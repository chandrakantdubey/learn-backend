package lesson

import (
	"errors"
	"math"
	"reflect"
	"testing"
)

func cos(t *testing.T, a, b []float64) float64 {
	t.Helper()
	v, err := CosineSimilarity(a, b)
	if err != nil {
		t.Fatal(err)
	}
	return v
}

func near(t *testing.T, got, want float64) {
	t.Helper()
	if math.Abs(got-want) > 1e-9 {
		t.Fatalf("got %v want %v", got, want)
	}
}

func TestCosineBasicCases(t *testing.T) {
	near(t, cos(t, []float64{1, 2, 3}, []float64{1, 2, 3}), 1)
	near(t, cos(t, []float64{1, 0}, []float64{0, 1}), 0)
	near(t, cos(t, []float64{1, 1}, []float64{-1, -1}), -1)
	near(t, cos(t, []float64{1, 2}, []float64{10, 20}), 1)
}

func TestCosineZeroVectorsAndMismatch(t *testing.T) {
	if cos(t, []float64{0, 0}, []float64{1, 2}) != 0 || cos(t, []float64{0, 0}, []float64{0, 0}) != 0 {
		t.Fatal("zero vectors have similarity 0")
	}
	if _, err := CosineSimilarity([]float64{1}, []float64{1, 2}); !errors.Is(err, ErrDimension) {
		t.Fatalf("err=%v", err)
	}
}

type M = map[string]any

func sample() *Index {
	ix := NewIndex(2)
	ix.Add("east", []float64{1, 0}, M{"lang": "en", "tenant": "a"})
	ix.Add("north", []float64{0, 1}, M{"lang": "fr", "tenant": "a"})
	ix.Add("northeast", []float64{1, 1}, M{"lang": "en", "tenant": "b"})
	ix.Add("west", []float64{-1, 0}, M{"lang": "en", "tenant": "b"})
	return ix
}

func ids(hits []Hit) []string {
	out := []string{}
	for _, h := range hits {
		out = append(out, h.ID)
	}
	return out
}

func TestNearestBestFirst(t *testing.T) {
	hits, err := sample().Search([]float64{1, 0.1}, 2, nil)
	if err != nil || !reflect.DeepEqual(ids(hits), []string{"east", "northeast"}) || hits[0].Score <= hits[1].Score {
		t.Fatalf("hits=%+v err=%v", hits, err)
	}
	if !reflect.DeepEqual(hits[0].Metadata, M{"lang": "en", "tenant": "a"}) {
		t.Fatalf("metadata=%v", hits[0].Metadata)
	}
}

func TestTiesBreakByID(t *testing.T) {
	ix := NewIndex(2)
	ix.Add("b", []float64{1, 0}, nil)
	ix.Add("a", []float64{2, 0}, nil)
	ix.Add("c", []float64{3, 0}, nil)
	hits, _ := ix.Search([]float64{1, 0}, 3, nil)
	if !reflect.DeepEqual(ids(hits), []string{"a", "b", "c"}) {
		t.Fatalf("hits=%v", ids(hits))
	}
}

func TestFilterIsAppliedBeforeRanking(t *testing.T) {
	hits, _ := sample().Search([]float64{1, 0}, 2, func(m map[string]any) bool { return m["tenant"] == "b" })
	if !reflect.DeepEqual(ids(hits), []string{"northeast", "west"}) {
		t.Fatalf("hits=%v", ids(hits))
	}
}

func TestAddReplacesRemoveRemovesAndKBounds(t *testing.T) {
	ix := sample()
	ix.Add("east", []float64{0, 1}, nil)
	if ix.Size() != 4 {
		t.Fatalf("size=%d", ix.Size())
	}
	if hits, _ := ix.Search([]float64{0, 1}, 1, nil); hits[0].ID != "east" {
		t.Fatalf("hits=%v", ids(hits))
	}
	if !ix.Remove("east") || ix.Remove("east") {
		t.Fatal("remove misbehaved")
	}
	if hits, _ := ix.Search([]float64{1, 0}, 0, nil); hits == nil || len(hits) != 0 {
		t.Fatalf("hits=%#v", hits)
	}
	if hits, _ := ix.Search([]float64{1, 0}, 100, nil); len(hits) != 3 {
		t.Fatalf("len=%d", len(hits))
	}
}

func TestDimensionChecksAndDefensiveCopy(t *testing.T) {
	ix := NewIndex(2)
	if err := ix.Add("x", []float64{1, 2, 3}, nil); !errors.Is(err, ErrDimension) {
		t.Fatalf("err=%v", err)
	}
	if _, err := ix.Search([]float64{1}, 1, nil); !errors.Is(err, ErrDimension) {
		t.Fatalf("err=%v", err)
	}
	v := []float64{1, 0}
	ix.Add("x", v, nil)
	v[0] = -1
	hits, _ := ix.Search([]float64{1, 0}, 1, nil)
	near(t, hits[0].Score, 1)
}
