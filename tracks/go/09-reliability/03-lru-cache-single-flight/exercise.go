package lesson

import (
	"time"
)

type Cache struct {
	// add fields
}

func NewCache(max int, ttl time.Duration, now func() time.Time) *Cache {
	panic("TODO: NewCache")
}

func (c *Cache) Set(key string, value any) { panic("TODO: Set") }

func (c *Cache) SetTTL(key string, value any, ttl time.Duration) { panic("TODO: SetTTL") }

func (c *Cache) Get(key string) (any, bool) { panic("TODO: Get") }

func (c *Cache) Has(key string) bool { panic("TODO: Has") }

func (c *Cache) Delete(key string) bool { panic("TODO: Delete") }

func (c *Cache) Size() int { panic("TODO: Size") }

type Group struct {
	// add fields
}

func (g *Group) Do(key string, fn func() (any, error)) (any, error) {
	panic("TODO: Do")
}
