package llmclient

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"sync"
	"testing"
	"testing/iotest"
	"time"
)

// ------------------------------------------------------------------ fake model server

// step is one scripted response. The server plays the script in order and repeats the last step.
type step struct {
	status  int
	headers map[string]string
	json    any
	raw     *string
	sse     []string // pieces written and flushed one by one; "__DESTROY__" and "__HANG__" are special
	gap     time.Duration
	hang    bool // never answer
	destroy bool // close the connection without answering
}

type recorded struct {
	Method string
	URL    string
	Header http.Header
	Body   map[string]any
}

type fakeLLM struct {
	URL string

	mu       sync.Mutex
	requests []recorded
	index    int
	script   []step
	done     chan struct{}
}

func startFake(t *testing.T, script ...step) *fakeLLM {
	t.Helper()
	f := &fakeLLM{script: script, done: make(chan struct{})}
	srv := httptest.NewServer(http.HandlerFunc(f.handle))
	f.URL = srv.URL
	t.Cleanup(func() {
		close(f.done)
		srv.CloseClientConnections()
		srv.Close()
	})
	return f
}

func (f *fakeLLM) count() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return len(f.requests)
}

func (f *fakeLLM) request(i int) recorded {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.requests[i]
}

func (f *fakeLLM) handle(w http.ResponseWriter, r *http.Request) {
	raw, _ := io.ReadAll(r.Body)
	rec := recorded{Method: r.Method, URL: r.URL.Path, Header: r.Header.Clone()}
	_ = json.Unmarshal(raw, &rec.Body)
	f.mu.Lock()
	f.requests = append(f.requests, rec)
	s := f.script[min(f.index, len(f.script)-1)]
	f.index++
	f.mu.Unlock()
	f.respond(w, r, s)
}

func (f *fakeLLM) block(r *http.Request) {
	select {
	case <-r.Context().Done():
	case <-f.done:
	}
}

func kill(w http.ResponseWriter) {
	if fl, ok := w.(http.Flusher); ok {
		fl.Flush()
	}
	if conn, _, err := w.(http.Hijacker).Hijack(); err == nil {
		conn.Close()
	}
}

func (f *fakeLLM) respond(w http.ResponseWriter, r *http.Request, s step) {
	if s.hang {
		f.block(r)
		return
	}
	if s.destroy {
		kill(w)
		return
	}
	status := s.status
	if status == 0 {
		status = 200
	}
	if s.sse != nil {
		w.Header().Set("Content-Type", "text/event-stream")
		for k, v := range s.headers {
			w.Header().Set(k, v)
		}
		w.WriteHeader(status)
		fl := w.(http.Flusher)
		fl.Flush()
		for _, piece := range s.sse {
			switch piece {
			case "__DESTROY__":
				kill(w)
				return
			case "__HANG__":
				f.block(r)
				return
			}
			_, _ = w.Write([]byte(piece))
			fl.Flush()
			if s.gap > 0 {
				time.Sleep(s.gap)
			}
		}
		return
	}
	body := ""
	if s.raw != nil {
		body = *s.raw
	} else {
		b, _ := json.Marshal(s.json)
		body = string(b)
	}
	w.Header().Set("Content-Type", "application/json")
	for k, v := range s.headers {
		w.Header().Set(k, v)
	}
	w.WriteHeader(status)
	_, _ = w.Write([]byte(body))
}

// ---- response builders

type obj = map[string]any

func reply(content string) step {
	return step{json: obj{
		"id":      "x",
		"choices": []any{obj{"index": 0, "message": obj{"role": "assistant", "content": content}, "finish_reason": "stop"}},
		"usage":   obj{"prompt_tokens": 5, "completion_tokens": 3, "total_tokens": 8},
	}}
}

type callSpec struct {
	id   string
	name string
	args any // string is sent as-is, anything else is JSON-encoded
}

func toolReply(calls ...callSpec) step {
	var out []any
	for i, c := range calls {
		id := c.id
		if id == "" {
			id = fmt.Sprintf("call_%d", i+1)
		}
		args, ok := c.args.(string)
		if !ok {
			b, _ := json.Marshal(c.args)
			args = string(b)
		}
		out = append(out, obj{"id": id, "type": "function", "function": obj{"name": c.name, "arguments": args}})
	}
	return step{json: obj{"choices": []any{obj{"index": 0, "message": obj{"role": "assistant", "content": nil, "tool_calls": out}, "finish_reason": "tool_calls"}}}}
}

func errStep(status int, message string, headers ...string) step {
	h := map[string]string{}
	for i := 0; i+1 < len(headers); i += 2 {
		h[headers[i]] = headers[i+1]
	}
	return step{status: status, headers: h, json: obj{"error": obj{"message": message, "type": "test"}}}
}

func sseData(v any) string {
	if s, ok := v.(string); ok {
		return "data: " + s + "\n\n"
	}
	b, _ := json.Marshal(v)
	return "data: " + string(b) + "\n\n"
}

func delta(d obj, finish ...string) string {
	choice := obj{"index": 0, "delta": d}
	if len(finish) > 0 {
		choice["finish_reason"] = finish[0]
	}
	return sseData(obj{"choices": []any{choice}})
}

const done = "data: [DONE]\n\n"

// ---- client helpers

type sleepLog struct {
	mu sync.Mutex
	d  []time.Duration
}

func (s *sleepLog) add(d time.Duration) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.d = append(s.d, d)
}

func (s *sleepLog) get() []time.Duration {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]time.Duration(nil), s.d...)
}

func newClient(f *fakeLLM, mod ...func(*Options)) (*Client, *sleepLog) {
	log := &sleepLog{}
	o := DefaultOptions(f.URL, "sk-test", "test-model")
	o.Timeout = 2 * time.Second
	o.Sleep = func(ctx context.Context, d time.Duration) error { log.add(d); return nil }
	for _, m := range mod {
		m(&o)
	}
	return NewClient(o), log
}

func user(content string) []Message { return []Message{{Role: "user", Content: content}} }

func ctxT(t *testing.T) context.Context {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	t.Cleanup(cancel)
	return ctx
}

func wantCode(t *testing.T, err error, code Code) *LlmError {
	t.Helper()
	var le *LlmError
	if !errors.As(err, &le) {
		t.Fatalf("want *LlmError with code %q, got %T: %v", code, err, err)
	}
	if le.Code != code {
		t.Fatalf("want code %q, got %q (%s)", code, le.Code, le.Message)
	}
	return le
}

func eq(t *testing.T, got, want any, what ...string) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("%s\n got: %#v\nwant: %#v", strings.Join(what, " "), got, want)
	}
}

func j(t *testing.T, text string) any {
	t.Helper()
	var v any
	if err := json.Unmarshal([]byte(text), &v); err != nil {
		t.Fatal(err)
	}
	return v
}

func ms(n int) time.Duration { return time.Duration(n) * time.Millisecond }

// ------------------------------------------------------------------ SSE parser

// chunks returns a reader that hands out one piece per Read call.
func chunks(pieces ...string) io.Reader {
	return &chunkReader{pieces: pieces}
}

type chunkReader struct {
	pieces []string
}

func (c *chunkReader) Read(p []byte) (int, error) {
	if len(c.pieces) == 0 {
		return 0, io.EOF
	}
	n := copy(p, c.pieces[0])
	c.pieces[0] = c.pieces[0][n:]
	if c.pieces[0] == "" {
		c.pieces = c.pieces[1:]
	}
	return n, nil
}

func parseAll(t *testing.T, r io.Reader) []Event {
	t.Helper()
	var events []Event
	if err := ParseSSE(r, func(e Event) bool { events = append(events, e); return true }); err != nil {
		t.Fatal(err)
	}
	return events
}

func datas(events []Event) []string {
	out := []string{}
	for _, e := range events {
		out = append(out, e.Data)
	}
	return out
}

func str(s string) *string { return &s }

func TestParseSSEBasicEventsDefaultNameIDs(t *testing.T) {
	defer guard(t)
	events := parseAll(t, chunks("data: one\n\nevent: ping\ndata: two\nid: 7\n\n"))
	eq(t, events, []Event{{Event: "message", Data: "one"}, {Event: "ping", Data: "two", ID: str("7")}})
}

func TestParseSSEMultilineDataSpacesCommentsUnknownFields(t *testing.T) {
	defer guard(t)
	input := ": keep-alive\ndata:  two spaces\ndata:no-space\nretry: 5000\nfoo: bar\ndata\n\n"
	eq(t, parseAll(t, chunks(input)), []Event{{Event: "message", Data: " two spaces\nno-space\n"}})
}

func TestParseSSEEmptyDataDispatchedNoDataNot(t *testing.T) {
	defer guard(t)
	eq(t, datas(parseAll(t, chunks("data:\n\n"))), []string{""})
	eq(t, len(parseAll(t, chunks("event: x\n\n: comment\n\n"))), 0)
}

func TestParseSSELineEndings(t *testing.T) {
	defer guard(t)
	for _, nl := range []string{"\n", "\r\n", "\r"} {
		in := "data: a" + nl + "data: b" + nl + nl + "data: c" + nl + nl
		eq(t, datas(parseAll(t, chunks(in))), []string{"a\nb", "c"}, fmt.Sprintf("%q", nl))
	}
	// \r\n split across chunks must not produce an extra blank line
	eq(t, datas(parseAll(t, chunks("data: x\r", "\n\r", "\ndata: y\r\n\r\n"))), []string{"x", "y"})
}

func TestParseSSEAnyChunkingGivesSameEvents(t *testing.T) {
	defer guard(t)
	text := "data: {\"a\":1}\n\nevent: e\ndata: héllo ✓ 🙂\n\n: c\ndata: last\n\n"
	whole := parseAll(t, chunks(text))
	eq(t, len(whole), 3)
	eq(t, parseAll(t, iotest.OneByteReader(strings.NewReader(text))), whole, "one byte at a time")
	eq(t, whole[1].Data, "héllo ✓ 🙂")
	for size := 1; size < 12; size++ {
		var pieces []string
		for i := 0; i < len(text); i += size {
			pieces = append(pieces, text[i:min(i+size, len(text))])
		}
		eq(t, parseAll(t, chunks(pieces...)), whole, fmt.Sprintf("chunk size %d", size))
	}
}

func TestParseSSEPartialEventDiscardedBOMIgnored(t *testing.T) {
	defer guard(t)
	eq(t, datas(parseAll(t, chunks("data: done\n\ndata: cut off"))), []string{"done"})
	eq(t, datas(parseAll(t, chunks("\uFEFFdata: x\n\n"))), []string{"x"})
	eq(t, datas(parseAll(t, chunks("\xEF", "\xBB", "\xBFdata: x\n\n"))), []string{"x"}, "BOM split over chunks")
	eq(t, datas(parseAll(t, chunks("data: a\n\n\uFEFFdata: b\n\n"))), []string{"a"}, "a BOM after the first event is not a BOM")
}

func TestParseSSEStopsWhenYieldReturnsFalseAndReportsReadErrors(t *testing.T) {
	defer guard(t)
	var seen []string
	err := ParseSSE(chunks("data: a\n\ndata: b\n\ndata: c\n\n"), func(e Event) bool { seen = append(seen, e.Data); return len(seen) < 2 })
	if err != nil {
		t.Fatal(err)
	}
	eq(t, seen, []string{"a", "b"})

	boom := errors.New("boom")
	r := io.MultiReader(strings.NewReader("data: a\n\ndata: half"), iotest.ErrReader(boom))
	seen = nil
	err = ParseSSE(r, func(e Event) bool { seen = append(seen, e.Data); return true })
	if !errors.Is(err, boom) {
		t.Fatalf("want the read error, got %v", err)
	}
	eq(t, seen, []string{"a"})
}

// ------------------------------------------------------------------ Complete

func TestCompleteRequestShapeAndParsedResponse(t *testing.T) {
	defer guard(t)
	f := startFake(t, reply("Hello there"))
	c, _ := newClient(f)
	temp := 0.2
	out, err := c.Complete(ctxT(t), user("Hi"), CallOptions{Temperature: &temp, MaxTokens: 50})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, out.Content, "Hello there")
	eq(t, out.FinishReason, "stop")
	eq(t, out.Usage, &Usage{PromptTokens: 5, CompletionTokens: 3, TotalTokens: 8})
	eq(t, out.ToolCalls, []ToolCall{})
	req := f.request(0)
	eq(t, req.Method, "POST")
	eq(t, req.URL, "/v1/chat/completions")
	eq(t, req.Header.Get("Authorization"), "Bearer sk-test")
	if !strings.Contains(req.Header.Get("Content-Type"), "application/json") {
		t.Fatalf("content type %q", req.Header.Get("Content-Type"))
	}
	eq(t, req.Body, j(t, `{"model":"test-model","messages":[{"role":"user","content":"Hi"}],"stream":false,"temperature":0.2,"max_tokens":50}`))
}

func TestCompleteOptionalFieldsOmittedTrailingSlashOK(t *testing.T) {
	defer guard(t)
	f := startFake(t, reply("x"))
	c, _ := newClient(f, func(o *Options) { o.BaseURL += "/" })
	if _, err := c.Complete(ctxT(t), user("Hi"), CallOptions{}); err != nil {
		t.Fatal(err)
	}
	body := f.request(0).Body
	keys := []string{}
	for k := range body {
		keys = append(keys, k)
	}
	eq(t, len(keys), 3, fmt.Sprint(keys))
	for _, k := range []string{"messages", "model", "stream"} {
		if _, ok := body[k]; !ok {
			t.Fatalf("missing %s", k)
		}
	}
	eq(t, f.request(0).URL, "/v1/chat/completions")
}

func TestCompleteToolsSentWithoutImplementation(t *testing.T) {
	defer guard(t)
	f := startFake(t, reply("x"))
	c, _ := newClient(f)
	params := `{"type":"object","properties":{"a":{"type":"number"}}}`
	tools := []Tool{
		{Name: "add", Description: "Add", Parameters: json.RawMessage(params), Fn: func(context.Context, map[string]any) (any, error) { return 1, nil }},
		{Name: "bare", Description: "No schema"},
	}
	if _, err := c.Complete(ctxT(t), user("Hi"), CallOptions{Tools: tools}); err != nil {
		t.Fatal(err)
	}
	eq(t, f.request(0).Body["tools"], j(t, `[
		{"type":"function","function":{"name":"add","description":"Add","parameters":`+params+`}},
		{"type":"function","function":{"name":"bare","description":"No schema","parameters":{"type":"object","properties":{}}}}]`))
}

func TestCompleteToolCallsParsedBadJSONKeptRaw(t *testing.T) {
	defer guard(t)
	f := startFake(t, toolReply(callSpec{"c1", "add", obj{"a": 1, "b": 2}}, callSpec{"c2", "broken", `{"a": `}, callSpec{"c3", "list", `[1,2]`}, callSpec{"c4", "none", ``}))
	c, _ := newClient(f)
	out, err := c.Complete(ctxT(t), user("Hi"), CallOptions{})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, out.Content, "")
	eq(t, out.FinishReason, "tool_calls")
	eq(t, out.ToolCalls, []ToolCall{
		{ID: "c1", Name: "add", Arguments: map[string]any{"a": 1.0, "b": 2.0}, RawArguments: `{"a":1,"b":2}`},
		{ID: "c2", Name: "broken", Arguments: nil, RawArguments: `{"a": `},
		{ID: "c3", Name: "list", Arguments: nil, RawArguments: `[1,2]`},
		{ID: "c4", Name: "none", Arguments: map[string]any{}, RawArguments: ``},
	})
}

func TestComplete429HonorsRetryAfter503UsesBackoff(t *testing.T) {
	defer guard(t)
	f := startFake(t, errStep(429, "slow down", "Retry-After", "2"), errStep(503, "overloaded"), reply("finally"))
	c, sleeps := newClient(f, func(o *Options) { o.MaxRetries = 3 })
	out, err := c.Complete(ctxT(t), user("Hi"), CallOptions{})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, out.Content, "finally")
	eq(t, sleeps.get(), []time.Duration{2 * time.Second, time.Second})
	eq(t, f.count(), 3)
}

func TestCompleteBackoffDoublesRetryAfterCapped(t *testing.T) {
	defer guard(t)
	f := startFake(t, errStep(500, "a"), errStep(502, "b"), errStep(504, "c"), errStep(429, "d", "Retry-After", "3600"), reply("ok"))
	c, sleeps := newClient(f, func(o *Options) { o.MaxRetries = 4 })
	if _, err := c.Complete(ctxT(t), user("x"), CallOptions{}); err != nil {
		t.Fatal(err)
	}
	eq(t, sleeps.get(), []time.Duration{ms(500), ms(1000), ms(2000), 60 * time.Second})
}

func TestCompleteGivesUpAfterMaxRetriesWithLastError(t *testing.T) {
	defer guard(t)
	f := startFake(t, errStep(503, "still down"))
	c, sleeps := newClient(f, func(o *Options) { o.MaxRetries = 2 })
	_, err := c.Complete(ctxT(t), user("Hi"), CallOptions{})
	le := wantCode(t, err, CodeHTTPError)
	eq(t, le.Status, 503)
	if !strings.Contains(le.Message, "still down") {
		t.Fatalf("message %q", le.Message)
	}
	eq(t, f.count(), 3)
	eq(t, len(sleeps.get()), 2)
}

func TestCompleteOther4xxFailImmediately(t *testing.T) {
	defer guard(t)
	for _, status := range []int{400, 401, 403, 404, 422} {
		f := startFake(t, errStep(status, fmt.Sprintf("bad thing %d", status)))
		c, sleeps := newClient(f)
		_, err := c.Complete(ctxT(t), user("Hi"), CallOptions{})
		le := wantCode(t, err, CodeHTTPError)
		eq(t, le.Status, status)
		if !strings.Contains(le.Message, fmt.Sprintf("bad thing %d", status)) {
			t.Fatalf("message %q", le.Message)
		}
		eq(t, f.count(), 1, fmt.Sprintf("status %d must not be retried", status))
		eq(t, len(sleeps.get()), 0)
	}
}

func TestCompleteNonJSONErrorBody(t *testing.T) {
	defer guard(t)
	raw := "<html>Bad gateway</html>"
	f := startFake(t, step{status: 502, raw: &raw})
	c, _ := newClient(f, func(o *Options) { o.MaxRetries = 0 })
	_, err := c.Complete(ctxT(t), user("Hi"), CallOptions{})
	le := wantCode(t, err, CodeHTTPError)
	eq(t, le.Status, 502)
	if !strings.Contains(le.Message, "Bad gateway") {
		t.Fatalf("message %q", le.Message)
	}
}

func TestCompleteNetworkFailuresAreRetried(t *testing.T) {
	defer guard(t)
	f := startFake(t, step{destroy: true}, reply("recovered"))
	c, sleeps := newClient(f)
	out, err := c.Complete(ctxT(t), user("Hi"), CallOptions{})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, out.Content, "recovered")
	eq(t, sleeps.get(), []time.Duration{ms(500)})

	dead := startFake(t, step{destroy: true})
	c2, _ := newClient(dead, func(o *Options) { o.MaxRetries = 1 })
	_, err = c2.Complete(ctxT(t), user("Hi"), CallOptions{})
	wantCode(t, err, CodeNetwork)
	eq(t, dead.count(), 2)
}

func TestCompleteUnreachableServerIsNetworkError(t *testing.T) {
	defer guard(t)
	srv := httptest.NewServer(http.NotFoundHandler())
	url := srv.URL
	srv.Close()
	o := DefaultOptions(url, "k", "m")
	o.MaxRetries = 0
	_, err := NewClient(o).Complete(ctxT(t), user("Hi"), CallOptions{})
	wantCode(t, err, CodeNetwork)
}

func TestCompleteBadResponseIsNotRetried(t *testing.T) {
	defer guard(t)
	notJSON := "not json at all"
	for _, s := range []step{{json: obj{"choices": []any{}}}, {json: obj{"nothing": true}}, {raw: &notJSON}, {json: obj{"choices": []any{obj{"finish_reason": "stop"}}}}} {
		f := startFake(t, s)
		c, _ := newClient(f)
		_, err := c.Complete(ctxT(t), user("Hi"), CallOptions{})
		wantCode(t, err, CodeBadResponse)
		eq(t, f.count(), 1)
	}
}

func TestCompleteTimeoutsAreReportedAndRetried(t *testing.T) {
	defer guard(t)
	f := startFake(t, step{hang: true}, reply("second time lucky"))
	c, _ := newClient(f, func(o *Options) { o.Timeout = ms(50) })
	out, err := c.Complete(ctxT(t), user("Hi"), CallOptions{})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, out.Content, "second time lucky")

	stuck := startFake(t, step{hang: true})
	c2, _ := newClient(stuck, func(o *Options) { o.Timeout = ms(40); o.MaxRetries = 1 })
	started := time.Now()
	_, err = c2.Complete(ctxT(t), user("Hi"), CallOptions{})
	wantCode(t, err, CodeTimeout)
	if time.Since(started) > 1500*time.Millisecond {
		t.Fatal("took too long")
	}
	eq(t, stuck.count(), 2)
}

func TestCompleteCallerCanAbortAbortsAreNotRetried(t *testing.T) {
	defer guard(t)
	f := startFake(t, step{hang: true})
	c, sleeps := newClient(f, func(o *Options) { o.Timeout = 5 * time.Second; o.MaxRetries = 3 })
	ctx, cancel := context.WithCancel(ctxT(t))
	defer cancel()
	time.AfterFunc(ms(30), cancel)
	_, err := c.Complete(ctx, user("Hi"), CallOptions{})
	wantCode(t, err, CodeAborted)
	eq(t, f.count(), 1)
	eq(t, len(sleeps.get()), 0)

	done, stop := context.WithCancel(context.Background())
	stop()
	_, err = c.Complete(done, user("Hi"), CallOptions{})
	wantCode(t, err, CodeAborted)
	eq(t, f.count(), 1, "an already-cancelled context must not send a request")
}

// ------------------------------------------------------------------ Stream

type streamOut struct {
	texts []string
	final *Completion
	err   error
}

func runStream(ctx context.Context, c *Client, opts CallOptions) streamOut {
	var out streamOut
	out.final, out.err = c.Stream(ctx, user("Hi"), opts, func(d string) { out.texts = append(out.texts, d) })
	return out
}

func TestStreamYieldsTextDeltasThenResult(t *testing.T) {
	defer guard(t)
	f := startFake(t, step{sse: []string{delta(obj{"role": "assistant", "content": ""}), delta(obj{"content": "Hel"}), delta(obj{"content": "lo"}), delta(obj{}, "stop"), done}})
	c, _ := newClient(f)
	out := runStream(ctxT(t), c, CallOptions{})
	if out.err != nil {
		t.Fatal(out.err)
	}
	eq(t, out.texts, []string{"Hel", "lo"})
	eq(t, out.final, &Completion{Content: "Hello", ToolCalls: []ToolCall{}, FinishReason: "stop"})
	eq(t, f.request(0).Body["stream"], true)
}

func TestStreamSplitAtArbitraryByteBoundaries(t *testing.T) {
	defer guard(t)
	payload := delta(obj{"content": "héllo ✓ 🙂"}) + delta(obj{}, "stop") + done
	var pieces []string
	for i := 0; i < len(payload); i += 3 {
		pieces = append(pieces, payload[i:min(i+3, len(payload))])
	}
	f := startFake(t, step{sse: pieces})
	c, _ := newClient(f)
	out := runStream(ctxT(t), c, CallOptions{})
	if out.err != nil {
		t.Fatal(out.err)
	}
	eq(t, strings.Join(out.texts, ""), "héllo ✓ 🙂")
	eq(t, out.final.Content, "héllo ✓ 🙂")
}

func TestStreamAssemblesToolCallsFromFragments(t *testing.T) {
	defer guard(t)
	tc := func(index int, extra obj, fn obj, finish ...string) string {
		call := obj{"index": index, "function": fn}
		for k, v := range extra {
			call[k] = v
		}
		return delta(obj{"tool_calls": []any{call}}, finish...)
	}
	f := startFake(t, step{sse: []string{
		tc(0, obj{"id": "call_a", "type": "function"}, obj{"name": "add", "arguments": ""}),
		tc(0, nil, obj{"arguments": `{"a":`}),
		tc(1, obj{"id": "call_b"}, obj{"name": "echo", "arguments": `{"t`}),
		tc(0, nil, obj{"arguments": `1,"b":2}`}),
		tc(1, nil, obj{"arguments": `ext":"hi"}`}, "tool_calls"),
		done,
	}})
	c, _ := newClient(f)
	out := runStream(ctxT(t), c, CallOptions{})
	if out.err != nil {
		t.Fatal(out.err)
	}
	eq(t, out.final.FinishReason, "tool_calls")
	eq(t, out.final.ToolCalls, []ToolCall{
		{ID: "call_a", Name: "add", Arguments: map[string]any{"a": 1.0, "b": 2.0}, RawArguments: `{"a":1,"b":2}`},
		{ID: "call_b", Name: "echo", Arguments: map[string]any{"text": "hi"}, RawArguments: `{"text":"hi"}`},
	})
}

func TestStreamCommentsUsageAndFinishWithoutDone(t *testing.T) {
	defer guard(t)
	f := startFake(t, step{sse: []string{": ping\n\n", delta(obj{"content": "a"}), sseData(obj{"choices": []any{}, "usage": obj{"total_tokens": 9}}), delta(obj{}, "length")}})
	c, _ := newClient(f)
	out := runStream(ctxT(t), c, CallOptions{})
	if out.err != nil {
		t.Fatal(out.err)
	}
	eq(t, out.final, &Completion{Content: "a", ToolCalls: []ToolCall{}, FinishReason: "length", Usage: &Usage{TotalTokens: 9}})
}

func TestStreamErrorEventMidStream(t *testing.T) {
	defer guard(t)
	f := startFake(t, step{sse: []string{delta(obj{"content": "partial"}), sseData(obj{"error": obj{"message": "model overloaded"}})}})
	c, _ := newClient(f)
	out := runStream(ctxT(t), c, CallOptions{})
	le := wantCode(t, out.err, CodeStreamError)
	if !strings.Contains(le.Message, "overloaded") {
		t.Fatalf("message %q", le.Message)
	}
	eq(t, out.texts, []string{"partial"})
	if out.final != nil {
		t.Fatal("no result expected on error")
	}
}

func TestStreamBadEventJSON(t *testing.T) {
	defer guard(t)
	f := startFake(t, step{sse: []string{"data: {not json\n\n", done}})
	c, _ := newClient(f)
	wantCode(t, runStream(ctxT(t), c, CallOptions{}).err, CodeBadResponse)
}

func TestStreamCutConnectionIsNeverASilentSuccess(t *testing.T) {
	defer guard(t)
	f := startFake(t, step{sse: []string{delta(obj{"content": "half an ans"}), "__DESTROY__"}})
	c, _ := newClient(f)
	out := runStream(ctxT(t), c, CallOptions{})
	var le *LlmError
	if !errors.As(out.err, &le) || (le.Code != CodeStreamTruncated && le.Code != CodeNetwork) {
		t.Fatalf("want stream_truncated or network, got %v", out.err)
	}

	clean := startFake(t, step{sse: []string{delta(obj{"content": "cut"})}})
	c2, _ := newClient(clean)
	wantCode(t, runStream(ctxT(t), c2, CallOptions{}).err, CodeStreamTruncated)
}

func TestStreamHTTPErrorsBeforeBodyAreRetried(t *testing.T) {
	defer guard(t)
	f := startFake(t, errStep(429, "busy", "Retry-After", "1"), step{sse: []string{delta(obj{"content": "ok"}), delta(obj{}, "stop"), done}})
	c, sleeps := newClient(f)
	out := runStream(ctxT(t), c, CallOptions{})
	if out.err != nil {
		t.Fatal(out.err)
	}
	eq(t, out.final.Content, "ok")
	eq(t, sleeps.get(), []time.Duration{time.Second})

	bad := startFake(t, errStep(401, "bad key"))
	c2, _ := newClient(bad)
	le := wantCode(t, runStream(ctxT(t), c2, CallOptions{}).err, CodeHTTPError)
	eq(t, le.Status, 401)
	eq(t, bad.count(), 1)
}

func TestStreamAbortingStops(t *testing.T) {
	defer guard(t)
	f := startFake(t, step{sse: []string{delta(obj{"content": "one"}), "__HANG__"}})
	c, _ := newClient(f)
	ctx, cancel := context.WithCancel(ctxT(t))
	defer cancel()
	var texts []string
	_, err := c.Stream(ctx, user("Hi"), CallOptions{}, func(d string) { texts = append(texts, d); cancel() })
	wantCode(t, err, CodeAborted)
	eq(t, texts, []string{"one"})
}

func TestStreamTimeoutCoversConnectingNotTheWholeAnswer(t *testing.T) {
	defer guard(t)
	pieces := []string{delta(obj{"content": "a"}), delta(obj{"content": "b"}), delta(obj{"content": "c"}), delta(obj{}, "stop"), done}
	f := startFake(t, step{sse: pieces, gap: ms(30)})
	c, _ := newClient(f, func(o *Options) { o.Timeout = ms(80) })
	out := runStream(ctxT(t), c, CallOptions{})
	if out.err != nil {
		t.Fatal(out.err)
	}
	eq(t, out.final.Content, "abc")

	hang := startFake(t, step{hang: true})
	c2, _ := newClient(hang, func(o *Options) { o.Timeout = ms(40); o.MaxRetries = 0 })
	wantCode(t, runStream(ctxT(t), c2, CallOptions{}).err, CodeTimeout)
}

// ------------------------------------------------------------------ agent loop

func tools(extra ...Tool) []Tool {
	base := []Tool{
		{Name: "add", Description: "Add two numbers", Parameters: json.RawMessage(`{"type":"object","properties":{"a":{"type":"number"},"b":{"type":"number"}}}`),
			Fn: func(_ context.Context, a map[string]any) (any, error) {
				return obj{"sum": a["a"].(float64) + a["b"].(float64)}, nil
			}},
		{Name: "echo", Description: "Echo text", Fn: func(_ context.Context, a map[string]any) (any, error) { return a["text"], nil }},
	}
	out := []Tool{}
	for _, b := range base {
		replaced := false
		for _, e := range extra {
			if e.Name == b.Name {
				replaced = true
			}
		}
		if !replaced {
			out = append(out, b)
		}
	}
	return append(out, extra...)
}

func roles(ms []Message) []string {
	out := []string{}
	for _, m := range ms {
		out = append(out, m.Role)
	}
	return out
}

func requestMessages(t *testing.T, f *fakeLLM, i int) []any {
	t.Helper()
	return f.request(i).Body["messages"].([]any)
}

func TestAgentOneToolRoundTripThenFinalAnswer(t *testing.T) {
	defer guard(t)
	f := startFake(t, toolReply(callSpec{"call_1", "add", obj{"a": 2, "b": 3}}), reply("The sum is 5."))
	c, _ := newClient(f)
	res, err := RunAgent(ctxT(t), c, user("What is 2+3?"), tools(), AgentOptions{})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, res.Content, "The sum is 5.")
	eq(t, res.Steps, 2)
	eq(t, roles(res.Messages), []string{"user", "assistant", "tool", "assistant"})
	eq(t, res.Messages[1].ToolCalls, []MessageToolCall{{ID: "call_1", Type: "function", Function: FunctionCall{Name: "add", Arguments: `{"a":2,"b":3}`}}})
	eq(t, res.Messages[2], Message{Role: "tool", ToolCallID: "call_1", Content: `{"sum":5}`})

	second := requestMessages(t, f, 1)
	eq(t, len(second), 3)
	eq(t, second[1].(obj)["tool_calls"], j(t, `[{"id":"call_1","type":"function","function":{"name":"add","arguments":"{\"a\":2,\"b\":3}"}}]`))
	eq(t, second[2].(obj)["tool_call_id"], "call_1")
	eq(t, second[2].(obj)["role"], "tool")
	eq(t, len(f.request(0).Body["tools"].([]any)), 2)
	if _, has := requestMessages(t, f, 0)[0].(obj)["tool_calls"]; has {
		t.Fatal("user message must not have tool_calls")
	}
}

func TestAgentAssistantWithoutToolCallsOmitsField(t *testing.T) {
	defer guard(t)
	f := startFake(t, reply("hi"))
	c, _ := newClient(f)
	res, err := RunAgent(ctxT(t), c, user("go"), nil, AgentOptions{})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, res.Steps, 1)
	eq(t, res.Messages[1], Message{Role: "assistant", Content: "hi"})
	if _, has := f.request(0).Body["tools"]; has {
		t.Fatal("no tools must mean no tools field")
	}
	b, _ := json.Marshal(res.Messages[1])
	if strings.Contains(string(b), "tool_calls") {
		t.Fatalf("tool_calls must be omitted: %s", b)
	}
}

func TestAgentSeveralToolCallsInOrderStringsNotRequoted(t *testing.T) {
	defer guard(t)
	var order []string
	echo := Tool{Name: "echo", Description: "e", Fn: func(_ context.Context, a map[string]any) (any, error) {
		order = append(order, a["text"].(string))
		return a["text"], nil
	}}
	f := startFake(t, toolReply(callSpec{"a", "echo", obj{"text": "first"}}, callSpec{"b", "echo", obj{"text": "second"}}), reply("done"))
	c, _ := newClient(f)
	res, err := RunAgent(ctxT(t), c, user("go"), tools(echo), AgentOptions{})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, order, []string{"first", "second"})
	var got [][2]string
	for _, m := range res.Messages {
		if m.Role == "tool" {
			got = append(got, [2]string{m.ToolCallID, m.Content})
		}
	}
	eq(t, got, [][2]string{{"a", "first"}, {"b", "second"}})
}

func TestAgentToolFailuresAreReportedAndLoopContinues(t *testing.T) {
	defer guard(t)
	boom := Tool{Name: "boom", Description: "fails", Fn: func(context.Context, map[string]any) (any, error) { return nil, errors.New("database is down") }}
	panics := Tool{Name: "panics", Description: "panics", Fn: func(context.Context, map[string]any) (any, error) { panic("index out of range") }}
	f := startFake(t,
		toolReply(callSpec{"1", "boom", obj{}}, callSpec{"2", "nope", obj{}}, callSpec{"3", "add", `{"a": `}, callSpec{"4", "add", `[1,2]`}, callSpec{"5", "panics", obj{}}),
		reply("recovered"))
	c, _ := newClient(f)
	res, err := RunAgent(ctxT(t), c, user("go"), tools(boom, panics), AgentOptions{})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, res.Content, "recovered")
	var msgs []string
	for _, m := range res.Messages {
		if m.Role == "tool" {
			var e struct{ Error string }
			if err := json.Unmarshal([]byte(m.Content), &e); err != nil {
				t.Fatalf("tool content must be JSON: %q", m.Content)
			}
			msgs = append(msgs, e.Error)
		}
	}
	eq(t, len(msgs), 5)
	for i, want := range []string{"database is down", "unknown tool: nope", "invalid arguments", "invalid arguments", "index out of range"} {
		if !strings.Contains(msgs[i], want) {
			t.Fatalf("message %d: %q does not contain %q", i, msgs[i], want)
		}
	}
	for _, m := range msgs {
		if strings.Contains(m, "goroutine") || strings.Contains(m, ".go:") {
			t.Fatalf("stack trace leaked: %q", m)
		}
	}
}

func TestAgentUnusualToolNamesAreUnknown(t *testing.T) {
	defer guard(t)
	f := startFake(t, toolReply(callSpec{"1", "constructor", obj{}}, callSpec{"2", "__proto__", obj{}}, callSpec{"3", "", obj{}}), reply("ok"))
	c, _ := newClient(f)
	res, err := RunAgent(ctxT(t), c, user("go"), tools(), AgentOptions{})
	if err != nil {
		t.Fatal(err)
	}
	n := 0
	for _, m := range res.Messages {
		if m.Role == "tool" {
			n++
			if !strings.Contains(m.Content, "unknown tool") {
				t.Fatalf("content %q", m.Content)
			}
		}
	}
	eq(t, n, 3)
}

func TestAgentToolResultEncoding(t *testing.T) {
	defer guard(t)
	values := Tool{Name: "values", Fn: func(context.Context, map[string]any) (any, error) {
		return obj{"html": "<a href=\"x\">&</a>", "n": nil}, nil
	}}
	nothing := Tool{Name: "nothing", Fn: func(context.Context, map[string]any) (any, error) { return nil, nil }}
	f := startFake(t, toolReply(callSpec{"1", "values", obj{}}, callSpec{"2", "nothing", obj{}}), reply("ok"))
	c, _ := newClient(f)
	res, err := RunAgent(ctxT(t), c, user("go"), []Tool{values, nothing}, AgentOptions{})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, res.Messages[2].Content, `{"html":"<a href=\"x\">&</a>","n":null}`)
	eq(t, res.Messages[3].Content, `null`)
}

func TestAgentOversizedToolOutputIsTruncated(t *testing.T) {
	defer guard(t)
	big := Tool{Name: "big", Description: "big", Fn: func(context.Context, map[string]any) (any, error) { return strings.Repeat("x", 500), nil }}
	f := startFake(t, toolReply(callSpec{"1", "big", obj{}}), reply("ok"))
	c, _ := newClient(f)
	res, err := RunAgent(ctxT(t), c, user("go"), tools(big), AgentOptions{MaxToolOutput: 100})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, res.Messages[2].Content, strings.Repeat("x", 100)+"…[truncated]")

	multi := Tool{Name: "big", Fn: func(context.Context, map[string]any) (any, error) { return strings.Repeat("é🙂", 100), nil }}
	f2 := startFake(t, toolReply(callSpec{"1", "big", obj{}}), reply("ok"))
	c2, _ := newClient(f2)
	res, err = RunAgent(ctxT(t), c2, user("go"), []Tool{multi}, AgentOptions{MaxToolOutput: 5})
	if err != nil {
		t.Fatal(err)
	}
	eq(t, res.Messages[2].Content, "é🙂é🙂é…[truncated]", "limit counts characters, not bytes")
}

func TestAgentModelThatNeverStopsHitsMaxSteps(t *testing.T) {
	defer guard(t)
	f := startFake(t, toolReply(callSpec{"loop", "add", obj{"a": 1, "b": 1}}))
	c, _ := newClient(f)
	_, err := RunAgent(ctxT(t), c, user("go"), tools(), AgentOptions{MaxSteps: 3})
	wantCode(t, err, CodeMaxSteps)
	eq(t, f.count(), 3)
}

func TestAgentDefaultMaxStepsIsEight(t *testing.T) {
	defer guard(t)
	f := startFake(t, toolReply(callSpec{"loop", "add", obj{"a": 1, "b": 1}}))
	c, _ := newClient(f)
	_, err := RunAgent(ctxT(t), c, user("go"), tools(), AgentOptions{})
	wantCode(t, err, CodeMaxSteps)
	eq(t, f.count(), 8)
}

type ctxKey struct{}

func TestAgentDoesNotMutateMessagesAndPassesContextToTools(t *testing.T) {
	defer guard(t)
	input := user("go")
	snapshot := append([]Message(nil), input...)
	var seen any
	probe := Tool{Name: "add", Description: "a", Fn: func(ctx context.Context, _ map[string]any) (any, error) {
		seen = ctx.Value(ctxKey{})
		return 1, nil
	}}
	f := startFake(t, toolReply(callSpec{"", "add", obj{"a": 1, "b": 2}}), reply("done"))
	c, _ := newClient(f)
	ctx := context.WithValue(ctxT(t), ctxKey{}, "marker")
	if _, err := RunAgent(ctx, c, input, []Tool{probe}, AgentOptions{}); err != nil {
		t.Fatal(err)
	}
	eq(t, input, snapshot)
	eq(t, seen, "marker")
}

func TestAgentDoesNotWriteIntoSpareCapacityOfCallerSlice(t *testing.T) {
	defer guard(t)
	backing := make([]Message, 1, 10)
	backing[0] = Message{Role: "user", Content: "go"}
	f := startFake(t, reply("done"))
	c, _ := newClient(f)
	if _, err := RunAgent(ctxT(t), c, backing, nil, AgentOptions{}); err != nil {
		t.Fatal(err)
	}
	eq(t, backing[:2][1], Message{}, "spare capacity must stay untouched")
}

func TestAgentClientErrorsPropagate(t *testing.T) {
	defer guard(t)
	f := startFake(t, errStep(401, "invalid api key"))
	c, _ := newClient(f)
	_, err := RunAgent(ctxT(t), c, user("go"), tools(), AgentOptions{})
	eq(t, wantCode(t, err, CodeHTTPError).Status, 401)
}

// ------------------------------------------------------------------ context budget

func msg(role, content string) Message { return Message{Role: role, Content: content} }

func tokens(m Message) int { return len(m.Content) }

func TestTrimEverythingFits(t *testing.T) {
	defer guard(t)
	messages := []Message{msg("system", "sys"), msg("user", "a"), msg("assistant", "b"), msg("user", "c")}
	out, err := TrimToBudget(messages, 1000, tokens)
	if err != nil {
		t.Fatal(err)
	}
	eq(t, out, messages)
	out[0].Content = "changed"
	eq(t, messages[0].Content, "sys", "returns a new slice")
}

func TestTrimKeepsSystemAndMostRecentThatFit(t *testing.T) {
	defer guard(t)
	messages := []Message{msg("system", strings.Repeat("S", 10)), msg("user", strings.Repeat("u", 30)), msg("assistant", strings.Repeat("a", 30)), msg("user", strings.Repeat("q", 30)), msg("assistant", strings.Repeat("r", 30))}
	out, err := TrimToBudget(messages, 80, tokens)
	if err != nil {
		t.Fatal(err)
	}
	eq(t, roles(out), []string{"system", "user", "assistant"})
	eq(t, out[1].Content[0], byte('q'))
}

func TestTrimSystemMessagesMoveToFront(t *testing.T) {
	defer guard(t)
	messages := []Message{msg("user", "u"), msg("system", "s1"), msg("assistant", "a"), msg("system", "s2"), msg("user", "q")}
	out, err := TrimToBudget(messages, 1000, tokens)
	if err != nil {
		t.Fatal(err)
	}
	eq(t, roles(out), []string{"system", "system", "user", "assistant", "user"})
}

func TestTrimToolCallsAndResultsKeptOrDroppedTogether(t *testing.T) {
	defer guard(t)
	call := Message{Role: "assistant", ToolCalls: []MessageToolCall{{ID: "1"}, {ID: "2"}}}
	tool := func(id string) Message {
		return Message{Role: "tool", Content: strings.Repeat("r", 20), ToolCallID: id}
	}
	messages := []Message{msg("system", "s"), msg("user", strings.Repeat("u", 40)), call, tool("1"), tool("2"), msg("user", "now")}

	tight, err := TrimToBudget(messages, 1+3+40-1, tokens) // no room for the tool group
	if err != nil {
		t.Fatal(err)
	}
	eq(t, roles(tight), []string{"system", "user"})
	eq(t, tight[1].Content, "now")

	roomy, err := TrimToBudget(messages, 1+3+40+20, tokens)
	if err != nil {
		t.Fatal(err)
	}
	eq(t, roles(roomy), []string{"system", "assistant", "tool", "tool", "user"})

	for _, budget := range []int{4, 10, 30, 50, 70, 100} {
		out, err := TrimToBudget(messages, budget, tokens)
		if err != nil {
			continue
		}
		nTools, hasCall := 0, false
		for _, m := range out {
			if m.Role == "tool" {
				nTools++
			}
			if len(m.ToolCalls) > 0 {
				hasCall = true
			}
		}
		if nTools != 0 && nTools != 2 {
			t.Fatalf("budget %d split a tool group", budget)
		}
		if nTools > 0 && !hasCall {
			t.Fatalf("budget %d kept tool results without their call", budget)
		}
	}
}

func TestTrimThrowsWhenEssentialsDoNotFit(t *testing.T) {
	defer guard(t)
	_, err := TrimToBudget([]Message{msg("system", strings.Repeat("x", 50)), msg("user", "hi")}, 20, tokens)
	wantCode(t, err, CodeContextTooLarge)
	_, err = TrimToBudget([]Message{msg("user", strings.Repeat("x", 50))}, 10, tokens)
	wantCode(t, err, CodeContextTooLarge)
}

func TestTrimDefaultTokenEstimate(t *testing.T) {
	defer guard(t)
	messages := []Message{msg("user", strings.Repeat("a", 40)), msg("user", strings.Repeat("b", 40)), msg("user", strings.Repeat("c", 40))}
	out, err := TrimToBudget(messages, 28, nil) // each message costs 14
	if err != nil {
		t.Fatal(err)
	}
	eq(t, len(out), 2)
	out, err = TrimToBudget(messages, 27, nil)
	if err != nil {
		t.Fatal(err)
	}
	eq(t, len(out), 1)
	out, err = TrimToBudget([]Message{msg("user", strings.Repeat("é", 5))}, 10, nil) // ceil(5/4)+4 = 6 characters, not bytes
	if err != nil {
		t.Fatal(err)
	}
	eq(t, len(out), 1)
}

// ------------------------------------------------------------------ structured output

func TestExtractJSONPlainFencedEmbeddedNested(t *testing.T) {
	defer guard(t)
	cases := []struct{ in, want string }{
		{`{"a":1}`, `{"a":1}`},
		{"  [1, 2, 3]\n", `[1,2,3]`},
		{"Sure! Here you go:\n```json\n{\"name\": \"x\", \"tags\": [\"a\"]}\n```\nAnything else?", `{"name":"x","tags":["a"]}`},
		{"```\n{\"plain\": true}\n```", `{"plain":true}`},
		{"The answer is {\"ok\": true, \"n\": {\"deep\": [1, {\"x\": \"}\"}]}} as requested.", `{"ok":true,"n":{"deep":[1,{"x":"}"}]}}`},
		{"Result: [1, 2] done", `[1,2]`},
		{"42", `42`},
		{"```JSON\n[true]\n```", `[true]`},
	}
	for _, c := range cases {
		got, err := ExtractJSON(c.in)
		if err != nil {
			t.Fatalf("%q: %v", c.in, err)
		}
		eq(t, got, j(t, c.want), fmt.Sprintf("%q", c.in))
	}
}

func TestExtractJSONStringsAndEscapesDoNotConfuseScanner(t *testing.T) {
	defer guard(t)
	got, err := ExtractJSON(`text {"msg": "a \"quoted\" } brace", "n": 1} tail`)
	if err != nil {
		t.Fatal(err)
	}
	eq(t, got, obj{"msg": `a "quoted" } brace`, "n": 1.0})
}

func TestExtractJSONSkipsInvalidCandidatesAndThrowsWhenNone(t *testing.T) {
	defer guard(t)
	got, err := ExtractJSON("```json\n{broken\n```\nand also ```json\n{\"fixed\": 1}\n```")
	if err != nil {
		t.Fatal(err)
	}
	eq(t, got, obj{"fixed": 1.0})
	got, err = ExtractJSON(`{not json} but {"real": true}`)
	if err != nil {
		t.Fatal(err)
	}
	eq(t, got, obj{"real": true})
	for _, bad := range []string{"no json here", "", "{unclosed", "```json\nnope\n```", "just {braces} words"} {
		_, err := ExtractJSON(bad)
		wantCode(t, err, CodeNoJSON)
	}
}

func person(v any) Validation {
	m, _ := v.(map[string]any)
	var errs []string
	if _, ok := m["name"].(string); !ok {
		errs = append(errs, "name must be a string")
	}
	if age, ok := m["age"].(float64); !ok || age != float64(int(age)) {
		errs = append(errs, "age must be an integer")
	}
	if len(errs) > 0 {
		return Validation{Errors: errs}
	}
	return Validation{OK: true, Value: m}
}

func TestGenerateStructuredValidFirstTry(t *testing.T) {
	defer guard(t)
	f := startFake(t, reply("```json\n{\"name\":\"Ada\",\"age\":36}\n```"))
	c, _ := newClient(f)
	out, err := GenerateStructured(ctxT(t), c, user("Give me a person"), person, DefaultMaxRepairs)
	if err != nil {
		t.Fatal(err)
	}
	eq(t, out, &StructuredResult{Value: obj{"name": "Ada", "age": 36.0}, Attempts: 1})
	eq(t, f.count(), 1)
}

func TestGenerateStructuredRepairsWithValidatorErrors(t *testing.T) {
	defer guard(t)
	f := startFake(t, reply(`{"name":"Ada","age":"thirty-six"}`), reply("I could not format that."), reply(`{"name":"Ada","age":36}`))
	c, _ := newClient(f)
	out, err := GenerateStructured(ctxT(t), c, user("Give me a person"), person, DefaultMaxRepairs)
	if err != nil {
		t.Fatal(err)
	}
	eq(t, out, &StructuredResult{Value: obj{"name": "Ada", "age": 36.0}, Attempts: 3})
	second := requestMessages(t, f, 1)
	eq(t, len(second), 3)
	eq(t, second[1].(obj)["role"], "assistant")
	eq(t, second[1].(obj)["content"], `{"name":"Ada","age":"thirty-six"}`)
	eq(t, second[2].(obj)["role"], "user")
	eq(t, second[2].(obj)["content"], "Your previous reply was invalid: age must be an integer. Reply with only the corrected JSON.")
	last := requestMessages(t, f, 2)
	eq(t, len(last), 5)
	if !strings.Contains(last[4].(obj)["content"].(string), "no JSON") {
		t.Fatalf("want the no-JSON repair message, got %v", last[4])
	}
}

func TestGenerateStructuredJoinsSeveralErrors(t *testing.T) {
	defer guard(t)
	f := startFake(t, reply(`{"name":5,"age":"x"}`), reply(`{"name":"a","age":1}`))
	c, _ := newClient(f)
	if _, err := GenerateStructured(ctxT(t), c, user("x"), person, DefaultMaxRepairs); err != nil {
		t.Fatal(err)
	}
	eq(t, requestMessages(t, f, 1)[2].(obj)["content"], "Your previous reply was invalid: name must be a string; age must be an integer. Reply with only the corrected JSON.")
}

func TestGenerateStructuredGivesUpAfterMaxRepairs(t *testing.T) {
	defer guard(t)
	f := startFake(t, reply(`{"name": 5}`))
	c, _ := newClient(f)
	_, err := GenerateStructured(ctxT(t), c, user("x"), person, 1)
	wantCode(t, err, CodeInvalidOutput)
	eq(t, f.count(), 2)

	f0 := startFake(t, reply(`{"name": 5}`))
	c0, _ := newClient(f0)
	_, err = GenerateStructured(ctxT(t), c0, user("x"), person, 0)
	wantCode(t, err, CodeInvalidOutput)
	eq(t, f0.count(), 1)
}

func TestGenerateStructuredTransportErrorsAreNotSwallowed(t *testing.T) {
	defer guard(t)
	f := startFake(t, errStep(401, "bad key"))
	c, _ := newClient(f)
	_, err := GenerateStructured(ctxT(t), c, user("x"), person, DefaultMaxRepairs)
	eq(t, wantCode(t, err, CodeHTTPError).Status, 401)
}

func TestGenerateStructuredDoesNotMutateCallerMessages(t *testing.T) {
	defer guard(t)
	backing := make([]Message, 1, 10)
	backing[0] = msg("user", "x")
	f := startFake(t, reply("nope"), reply(`{"name":"a","age":1}`))
	c, _ := newClient(f)
	if _, err := GenerateStructured(ctxT(t), c, backing, person, DefaultMaxRepairs); err != nil {
		t.Fatal(err)
	}
	eq(t, backing[:2][1], Message{})
}

// Compile-time check that *Client satisfies Completer.
var _ Completer = (*Client)(nil)
