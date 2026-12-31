package lesson

import (
	"reflect"
	"testing"
)

func TestListenersRunInOrderWithArgs(t *testing.T) {
	var e Emitter
	var seen []string
	e.On("x", func(a ...any) { seen = append(seen, "a", a[0].(string)) })
	e.On("x", func(a ...any) { seen = append(seen, "b", a[1].(string)) })
	if !e.Emit("x", "one", "two") || !reflect.DeepEqual(seen, []string{"a", "one", "b", "two"}) {
		t.Fatalf("seen=%v", seen)
	}
}

func TestEmitWithoutListeners(t *testing.T) {
	var e Emitter
	if e.Emit("nobody") {
		t.Fatal("no listeners must return false")
	}
}

func TestUnsubscribe(t *testing.T) {
	var e Emitter
	n := 0
	off := e.On("x", func(...any) { n++ })
	e.Emit("x")
	off()
	off()
	e.Emit("x")
	if n != 1 || e.ListenerCount("x") != 0 {
		t.Fatalf("n=%d count=%d", n, e.ListenerCount("x"))
	}
}

func TestOnce(t *testing.T) {
	var e Emitter
	n := 0
	e.Once("x", func(...any) { n++ })
	first := e.Emit("x")
	second := e.Emit("x")
	if !first || second || n != 1 {
		t.Fatalf("first=%v second=%v n=%d", first, second, n)
	}
}

func TestSameFunctionRegisteredTwiceRunsTwiceAndUnsubscribesIndependently(t *testing.T) {
	var e Emitter
	n := 0
	fn := func(...any) { n++ }
	off1 := e.On("x", fn)
	e.On("x", fn)
	off1()
	e.Emit("x")
	if n != 1 || e.ListenerCount("x") != 1 {
		t.Fatalf("n=%d count=%d", n, e.ListenerCount("x"))
	}
}

func TestListenersChangedDuringEmitApplyToTheNextEmit(t *testing.T) {
	var e Emitter
	var seen []string
	var offSecond func()
	e.On("x", func(...any) {
		seen = append(seen, "first")
		e.On("x", func(...any) { seen = append(seen, "added") }) // would deadlock if Emit held the lock
		offSecond()
	})
	offSecond = e.On("x", func(...any) { seen = append(seen, "second") })
	e.Emit("x")
	if !reflect.DeepEqual(seen, []string{"first", "second"}) {
		t.Fatalf("seen=%v", seen)
	}
	e.Emit("x")
	if !reflect.DeepEqual(seen[2:], []string{"first", "added"}) {
		t.Fatalf("second emit saw %v", seen[2:])
	}
}

func TestEventsAreIndependent(t *testing.T) {
	var e Emitter
	n := 0
	e.On("a", func(...any) { n++ })
	e.Emit("b")
	if n != 0 || e.ListenerCount("a") != 1 || e.ListenerCount("b") != 0 {
		t.Fatalf("n=%d", n)
	}
}
