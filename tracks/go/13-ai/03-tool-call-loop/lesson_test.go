package lesson

import (
	"errors"
	"reflect"
	"strings"
	"testing"
)

func f(v float64) *float64 { return &v }

var tools = map[string]Tool{
	"get_weather": {
		Params: map[string]Param{
			"city":  {Type: "string", Required: true},
			"units": {Type: "string", Enum: []any{"c", "f"}},
			"days":  {Type: "integer", Min: f(1), Max: f(7)},
		},
		Handler: func(a map[string]any) (any, error) { return map[string]any{"city": a["city"], "temp": 21}, nil },
	},
	"broken": {
		Params:  map[string]Param{},
		Handler: func(map[string]any) (any, error) { return nil, errors.New("secret db password in message") },
	},
}

type M = map[string]any

func TestValidCalls(t *testing.T) {
	args, errs := ValidateToolCall("get_weather", M{"city": "Oslo", "days": 3}, tools)
	if errs != nil || !reflect.DeepEqual(args, M{"city": "Oslo", "days": 3}) {
		t.Fatalf("args=%v errs=%v", args, errs)
	}
	args, errs = ValidateToolCall("get_weather", `{"city":"Oslo","units":"c","days":2}`, tools)
	if errs != nil || args["days"] != float64(2) || args["units"] != "c" {
		t.Fatalf("args=%v errs=%v", args, errs)
	}
}

func TestUnknownTools(t *testing.T) {
	for _, name := range []string{"rm_rf", "toString", "__proto__", ""} {
		if _, errs := ValidateToolCall(name, M{}, tools); !reflect.DeepEqual(errs, map[string]string{"tool": "unknown_tool"}) {
			t.Fatalf("%q: errs=%v", name, errs)
		}
	}
}

func TestArgumentsMustBeAnObject(t *testing.T) {
	for _, args := range []any{"{nope", "[1]", "null", `"x"`, nil, []any{1}, 5} {
		if _, errs := ValidateToolCall("broken", args, tools); !reflect.DeepEqual(errs, map[string]string{"arguments": "invalid_json"}) {
			t.Fatalf("%v: errs=%v", args, errs)
		}
	}
}

func TestArgumentErrorsAreReportedTogether(t *testing.T) {
	_, errs := ValidateToolCall("get_weather", M{"units": "k", "days": 1.5, "extra": 1}, tools)
	want := map[string]string{"city": "required", "units": "enum", "days": "type", "extra": "unknown_argument"}
	if !reflect.DeepEqual(errs, want) {
		t.Fatalf("errs=%v", errs)
	}
	cases := []struct {
		args M
		key  string
		want string
	}{
		{M{"city": "x", "days": 0}, "days", "min"},
		{M{"city": "x", "days": 8}, "days", "max"},
		{M{"city": 5}, "city", "type"},
		{M{"city": "x", "days": "3"}, "days", "type"},
	}
	for _, c := range cases {
		if _, errs := ValidateToolCall("get_weather", c.args, tools); errs[c.key] != c.want {
			t.Fatalf("%v: errs=%v", c.args, errs)
		}
	}
}

type script struct {
	replies []Reply
	seen    [][]Message
}

func (s *script) model(messages []Message) Reply {
	s.seen = append(s.seen, messages)
	i := len(s.seen) - 1
	if i >= len(s.replies) {
		i = len(s.replies) - 1
	}
	return s.replies[i]
}

func TestDirectAnswer(t *testing.T) {
	s := &script{replies: []Reply{{Type: "final", Content: "hi"}}}
	r := RunAgent(s.model, tools, "hello", 0)
	if r.Status != "done" || r.Output != "hi" || r.Steps != 1 || len(r.Messages) != 1 || r.Messages[0].Content != "hello" {
		t.Fatalf("r=%+v", r)
	}
}

func TestToolCallThenAnswer(t *testing.T) {
	s := &script{replies: []Reply{
		{Type: "tool_call", Name: "get_weather", Arguments: `{"city":"Oslo"}`},
		{Type: "final", Content: "21 degrees"},
	}}
	r := RunAgent(s.model, tools, "weather?", 5)
	if r.Status != "done" || r.Steps != 2 || len(r.Messages) != 3 || len(s.seen[1]) != 3 {
		t.Fatalf("r=%+v", r)
	}
	if r.Messages[1].Role != "assistant" || r.Messages[1].ToolCall.Name != "get_weather" {
		t.Fatalf("assistant message=%+v", r.Messages[1])
	}
	if got := r.Messages[2]; got.Role != "tool" || got.Name != "get_weather" || !reflect.DeepEqual(got.Result, M{"city": "Oslo", "temp": 21}) {
		t.Fatalf("tool message=%+v", got)
	}
}

func TestModelReceivesACopy(t *testing.T) {
	s := &script{replies: []Reply{{Type: "tool_call", Name: "get_weather", Arguments: M{"city": "x"}}, {Type: "final", Content: "ok"}}}
	RunAgent(s.model, tools, "q", 5)
	if len(s.seen[0]) != 1 {
		t.Fatalf("first call saw %d messages", len(s.seen[0]))
	}
}

func TestInvalidCallsAreNotExecuted(t *testing.T) {
	called := false
	guarded := map[string]Tool{"t": {
		Params:  map[string]Param{"n": {Type: "integer", Required: true}},
		Handler: func(map[string]any) (any, error) { called = true; return nil, nil },
	}}
	s := &script{replies: []Reply{
		{Type: "tool_call", Name: "t", Arguments: M{"n": "ten"}},
		{Type: "tool_call", Name: "nope", Arguments: M{}},
		{Type: "final", Content: "gave up"},
	}}
	r := RunAgent(s.model, guarded, "x", 5)
	if called || r.Status != "done" {
		t.Fatalf("called=%v status=%s", called, r.Status)
	}
	if !reflect.DeepEqual(r.Messages[2].Error, map[string]string{"n": "type"}) || !reflect.DeepEqual(r.Messages[4].Error, map[string]string{"tool": "unknown_tool"}) {
		t.Fatalf("messages=%+v", r.Messages)
	}
}

func TestHandlerFailuresDoNotLeak(t *testing.T) {
	s := &script{replies: []Reply{{Type: "tool_call", Name: "broken", Arguments: M{}}, {Type: "final", Content: "sorry"}}}
	r := RunAgent(s.model, tools, "x", 5)
	if !reflect.DeepEqual(r.Messages[2].Error, map[string]string{"handler": "failed"}) {
		t.Fatalf("message=%+v", r.Messages[2])
	}
	if strings.Contains(strings.ToLower(strings.Join(flatten(r.Messages), " ")), "secret") {
		t.Fatal("the exception text leaked into the conversation")
	}
}

func flatten(ms []Message) []string {
	var out []string
	for _, m := range ms {
		out = append(out, m.Content, m.Name)
		for _, v := range m.Error {
			out = append(out, v)
		}
	}
	return out
}

func TestRunawayLoopStops(t *testing.T) {
	s := &script{replies: []Reply{{Type: "tool_call", Name: "get_weather", Arguments: M{"city": "x"}}}}
	r := RunAgent(s.model, tools, "x", 3)
	if r.Status != "max_steps" || r.Steps != 3 || len(s.seen) != 3 {
		t.Fatalf("r=%+v calls=%d", r, len(s.seen))
	}
}

func TestBadModelReply(t *testing.T) {
	s := &script{replies: []Reply{{Type: "banana"}}}
	if r := RunAgent(s.model, tools, "x", 5); r.Status != "error" || r.Reason != "bad_model_reply" {
		t.Fatalf("r=%+v", r)
	}
}
