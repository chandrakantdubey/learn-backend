package lesson

import (
	"errors"
	"reflect"
	"testing"
)

func tag(name string, trace *[]string) Middleware {
	return func(ctx Ctx, next Next) error {
		*trace = append(*trace, name+":in")
		err := next()
		*trace = append(*trace, name+":out")
		return err
	}
}

func TestOnionOrder(t *testing.T) {
	var trace []string
	run := Compose([]Middleware{tag("a", &trace), tag("b", &trace)}, func(Ctx) error {
		trace = append(trace, "final")
		return nil
	})
	if err := run(Ctx{}); err != nil {
		t.Fatal(err)
	}
	want := []string{"a:in", "b:in", "final", "b:out", "a:out"}
	if !reflect.DeepEqual(trace, want) {
		t.Fatalf("trace=%v", trace)
	}
}

func TestNoMiddleware(t *testing.T) {
	ctx := Ctx{"x": 4}
	err := Compose(nil, func(c Ctx) error { c["y"] = c["x"].(int) * 2; return nil })(ctx)
	if err != nil || ctx["y"] != 8 {
		t.Fatalf("ctx=%v err=%v", ctx, err)
	}
}

func TestShortCircuit(t *testing.T) {
	denied := errors.New("denied")
	called := false
	run := Compose([]Middleware{func(Ctx, Next) error { return denied }}, func(Ctx) error { called = true; return nil })
	if err := run(Ctx{}); !errors.Is(err, denied) || called {
		t.Fatalf("err=%v called=%v", err, called)
	}
}

func TestMiddlewareCanChangeCtx(t *testing.T) {
	run := Compose([]Middleware{func(c Ctx, next Next) error { c["user"] = "ann"; return next() }},
		func(c Ctx) error { c["greeting"] = "hi " + c["user"].(string); return nil })
	ctx := Ctx{}
	run(ctx)
	if ctx["greeting"] != "hi ann" {
		t.Fatalf("ctx=%v", ctx)
	}
}

func TestNextTwiceReturnsErrorAndDoesNotRunTheChainAgain(t *testing.T) {
	runs := 0
	var second error
	run := Compose([]Middleware{func(c Ctx, next Next) error {
		next()
		second = next()
		return nil
	}}, func(Ctx) error { runs++; return nil })
	run(Ctx{})
	if !errors.Is(second, ErrNextTwice) || runs != 1 {
		t.Fatalf("second=%v runs=%d", second, runs)
	}
}

func TestErrorsPropagateAndCanBeWrapped(t *testing.T) {
	bad := errors.New("bad")
	wrap := func(c Ctx, next Next) error {
		if err := next(); err != nil {
			c["seen"] = err.Error()
			return nil
		}
		return nil
	}
	ctx := Ctx{}
	if err := Compose([]Middleware{wrap}, func(Ctx) error { return bad })(ctx); err != nil || ctx["seen"] != "bad" {
		t.Fatalf("err=%v ctx=%v", err, ctx)
	}
	if err := Compose(nil, func(Ctx) error { return bad })(Ctx{}); !errors.Is(err, bad) {
		t.Fatalf("err=%v", err)
	}
}

func TestReusableAcrossRequests(t *testing.T) {
	run := Compose([]Middleware{func(c Ctx, next Next) error { return next() }}, func(c Ctx) error { c["out"] = c["n"]; return nil })
	a, b := Ctx{"n": 1}, Ctx{"n": 5}
	run(a)
	run(b)
	if a["out"] != 1 || b["out"] != 5 {
		t.Fatalf("a=%v b=%v", a, b)
	}
}
