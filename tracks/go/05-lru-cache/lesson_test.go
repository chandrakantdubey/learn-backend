package lesson

import (
	"testing"
	"time"
)

func setup() (*Cache, *time.Time) {
	now := time.Unix(1000, 0)
	return NewCache(2, 10*time.Second, func() time.Time { return now }), &now
}

func TestBasic(t *testing.T) {
	c, _ := setup()
	c.Set("a", 1)
	if v, ok := c.Get("a"); !ok || v != 1 {
		t.Fatalf("get a: %v %v", v, ok)
	}
	if _, ok := c.Get("x"); ok {
		t.Fatal("miss expected")
	}
	if !c.Has("a") || !c.Delete("a") || c.Delete("a") {
		t.Fatal("has/delete misbehaved")
	}
}

func TestTTLAndHitsDoNotExtendIt(t *testing.T) {
	c, now := setup()
	c.Set("a", 1)
	*now = now.Add(9 * time.Second)
	if _, ok := c.Get("a"); !ok {
		t.Fatal("should be live at 9s")
	}
	*now = now.Add(1 * time.Second)
	if _, ok := c.Get("a"); ok {
		t.Fatal("should be expired at 10s")
	}
	if c.Size() != 0 {
		t.Fatalf("size %d", c.Size())
	}
}

func TestPerEntryTTL(t *testing.T) {
	c, now := setup()
	c.SetTTL("short", 1, time.Second)
	c.SetTTL("long", 2, time.Hour)
	*now = now.Add(5 * time.Second)
	if c.Has("short") || !c.Has("long") {
		t.Fatal("per-entry ttl ignored")
	}
}

func TestEvictsLeastRecentlyUsed(t *testing.T) {
	c, _ := setup()
	c.Set("a", 1)
	c.Set("b", 2)
	c.Get("a")
	c.Set("c", 3)
	if c.Has("b") || !c.Has("a") || !c.Has("c") {
		t.Fatal("wrong eviction")
	}
}

func TestHasDoesNotChangeRecency(t *testing.T) {
	c, _ := setup()
	c.Set("a", 1)
	c.Set("b", 2)
	c.Has("a")
	c.Set("c", 3)
	if c.Has("a") {
		t.Fatal("a should have been evicted")
	}
}

func TestExpiredDroppedBeforeLiveEvicted(t *testing.T) {
	c, now := setup()
	c.SetTTL("old", 1, time.Second)
	c.Set("live", 2)
	*now = now.Add(2 * time.Second)
	c.Set("new", 3)
	if !c.Has("live") || c.Size() != 2 {
		t.Fatal("live entry was evicted although an expired one existed")
	}
}

func TestOverwriteRefreshesTTLAndDoesNotEvict(t *testing.T) {
	c, now := setup()
	c.Set("a", 1)
	c.Set("b", 2)
	*now = now.Add(8 * time.Second)
	c.Set("a", 10)
	if c.Size() != 2 {
		t.Fatalf("size %d", c.Size())
	}
	*now = now.Add(4 * time.Second)
	if v, ok := c.Get("a"); !ok || v != 10 {
		t.Fatal("a should still be live")
	}
	if _, ok := c.Get("b"); ok {
		t.Fatal("b should have expired")
	}
}
