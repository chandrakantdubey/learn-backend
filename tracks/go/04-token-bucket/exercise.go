package lesson

type TokenBucket struct {
	// add fields
}

func NewTokenBucket(capacity, refillPerSec float64, now func() float64) *TokenBucket {
	panic("TODO: NewTokenBucket")
}

func (b *TokenBucket) Allow(cost float64) bool {
	panic("TODO: Allow")
}

func (b *TokenBucket) RetryAfter(cost float64) float64 {
	panic("TODO: RetryAfter")
}
