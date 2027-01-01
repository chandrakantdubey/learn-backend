package llmclient

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"net/http"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
	"unicode/utf8"
)

// Code classifies an LlmError.
type Code string

const (
	CodeHTTPError       Code = "http_error"
	CodeNetwork         Code = "network"
	CodeTimeout         Code = "timeout"
	CodeAborted         Code = "aborted"
	CodeBadResponse     Code = "bad_response"
	CodeStreamError     Code = "stream_error"
	CodeStreamTruncated Code = "stream_truncated"
	CodeMaxSteps        Code = "max_steps"
	CodeNoJSON          Code = "no_json"
	CodeInvalidOutput   Code = "invalid_output"
	CodeContextTooLarge Code = "context_too_large"
)

// LlmError is the only error type this package returns for its own failures.
// Status is the HTTP status for CodeHTTPError and 0 otherwise.
type LlmError struct {
	Code    Code
	Message string
	Status  int
}

func (e *LlmError) Error() string { return string(e.Code) + ": " + e.Message }

func newError(code Code, format string, args ...any) *LlmError {
	return &LlmError{Code: code, Message: fmt.Sprintf(format, args...)}
}

// Defaults.
const (
	DefaultMaxRetries    = 2
	DefaultTimeout       = 30 * time.Second
	DefaultMaxSteps      = 8
	DefaultMaxToolOutput = 10000
	DefaultMaxRepairs    = 2
	TruncationMarker     = "…[truncated]"
	MaxRetryAfter        = 60 * time.Second
)

// Event is one dispatched server-sent event. ID is nil when the event had no id field.
type Event struct {
	Event string
	Data  string
	ID    *string
}

// FunctionCall is the function part of a tool call inside a message.
type FunctionCall struct {
	Name      string `json:"name"`
	Arguments string `json:"arguments"`
}

// MessageToolCall is a tool call as it appears in an assistant message.
type MessageToolCall struct {
	ID       string       `json:"id"`
	Type     string       `json:"type"`
	Function FunctionCall `json:"function"`
}

// Message is one chat message. ToolCalls is set on assistant messages, ToolCallID on tool messages.
type Message struct {
	Role       string            `json:"role"`
	Content    string            `json:"content"`
	ToolCalls  []MessageToolCall `json:"tool_calls,omitempty"`
	ToolCallID string            `json:"tool_call_id,omitempty"`
}

// Tool is a function the model may call. Parameters is a JSON Schema object encoded as JSON;
// empty means {"type":"object","properties":{}}. Fn receives the decoded argument object.
type Tool struct {
	Name        string
	Description string
	Parameters  json.RawMessage
	Fn          func(ctx context.Context, args map[string]any) (any, error)
}

// ToolCall is a tool call returned by the model. Arguments is nil when RawArguments
// is not a JSON object.
type ToolCall struct {
	ID           string
	Name         string
	Arguments    map[string]any
	RawArguments string
}

// Usage is the token accounting a server may send.
type Usage struct {
	PromptTokens     int `json:"prompt_tokens"`
	CompletionTokens int `json:"completion_tokens"`
	TotalTokens      int `json:"total_tokens"`
}

// Completion is the result of Complete, and the final result of Stream.
type Completion struct {
	Content      string
	ToolCalls    []ToolCall
	FinishReason string
	Usage        *Usage
}

// CallOptions are the per-request options. Temperature and MaxTokens are omitted when nil and 0.
type CallOptions struct {
	Tools       []Tool
	Temperature *float64
	MaxTokens   int
}

// Options configure a Client. Use DefaultOptions for the documented defaults.
type Options struct {
	BaseURL    string
	APIKey     string
	Model      string
	HTTPClient *http.Client // nil: a new http.Client with no timeout (the Timeout field below applies)
	// Sleep waits before a retry. nil: wait on a timer, returning early when ctx ends.
	Sleep      func(ctx context.Context, d time.Duration) error
	MaxRetries int           // extra attempts after the first; 0 means none
	Timeout    time.Duration // per attempt; 0 means DefaultTimeout
}

// DefaultOptions returns Options with MaxRetries and Timeout set to their defaults.
func DefaultOptions(baseURL, apiKey, model string) Options {
	return Options{BaseURL: baseURL, APIKey: apiKey, Model: model, MaxRetries: DefaultMaxRetries, Timeout: DefaultTimeout}
}

// Client talks to an OpenAI-compatible chat completions endpoint.
type Client struct {
	opts Options
}

// NewClient applies the defaults for nil HTTPClient, nil Sleep and zero Timeout.
func NewClient(o Options) *Client {
	if o.HTTPClient == nil {
		o.HTTPClient = &http.Client{}
	}
	if o.Timeout == 0 {
		o.Timeout = DefaultTimeout
	}
	if o.Sleep == nil {
		o.Sleep = func(ctx context.Context, d time.Duration) error {
			t := time.NewTimer(d)
			defer t.Stop()
			select {
			case <-t.C:
				return nil
			case <-ctx.Done():
				return ctx.Err()
			}
		}
	}
	return &Client{opts: o}
}

// Completer is what RunAgent and GenerateStructured need from a client. *Client implements it.
type Completer interface {
	Complete(ctx context.Context, messages []Message, opts CallOptions) (*Completion, error)
}

// AgentOptions configure RunAgent. Zero values select DefaultMaxSteps and DefaultMaxToolOutput.
type AgentOptions struct {
	MaxSteps      int
	MaxToolOutput int // characters (runes)
}

// AgentResult is the outcome of RunAgent.
type AgentResult struct {
	Content  string
	Messages []Message
	Steps    int
}

// Validation is the result of a validator passed to GenerateStructured.
type Validation struct {
	OK     bool
	Value  any
	Errors []string
}

// StructuredResult is the outcome of GenerateStructured.
type StructuredResult struct {
	Value    any
	Attempts int
}

// ------------------------------------------------------------------ SSE

var utf8BOM = []byte{0xEF, 0xBB, 0xBF}

type sseParser struct {
	event   string
	hasEvt  bool
	data    []string
	hasData bool
	id      *string
}

// line handles one complete line and returns an event when the line was blank and data was pending.
func (p *sseParser) line(line string) (Event, bool) {
	if line == "" {
		defer func() { *p = sseParser{} }()
		if !p.hasData {
			return Event{}, false
		}
		name := "message"
		if p.hasEvt {
			name = p.event
		}
		return Event{Event: name, Data: strings.Join(p.data, "\n"), ID: p.id}, true
	}
	if line[0] == ':' {
		return Event{}, false
	}
	field, value, found := strings.Cut(line, ":")
	if found {
		value = strings.TrimPrefix(value, " ")
	}
	switch field {
	case "data":
		p.data = append(p.data, value)
		p.hasData = true
	case "event":
		p.event, p.hasEvt = value, true
	case "id":
		v := value
		p.id = &v
	}
	return Event{}, false
}

// ParseSSE reads a server-sent events stream from r and calls yield for every dispatched event,
// in order. It stops early, without error, when yield returns false. It returns the first read
// error other than io.EOF.
func ParseSSE(r io.Reader, yield func(Event) bool) error {
	var buf []byte
	var p sseParser
	chunk := make([]byte, 4096)
	first := true

	// drain cuts complete lines out of buf. A trailing \r may be half of \r\n, so it waits unless final.
	drain := func(final bool) bool {
		for {
			i := bytes.IndexAny(buf, "\r\n")
			if i < 0 {
				return true
			}
			n := 1
			if buf[i] == '\r' {
				if i == len(buf)-1 && !final {
					return true
				}
				if i+1 < len(buf) && buf[i+1] == '\n' {
					n = 2
				}
			}
			line := string(buf[:i])
			buf = buf[i+n:]
			if ev, ok := p.line(line); ok && !yield(ev) {
				return false
			}
		}
	}

	for {
		n, err := r.Read(chunk)
		buf = append(buf, chunk[:n]...)
		// A BOM can only be at the very start; wait until 3 bytes are known (or the stream ended).
		if first && (len(buf) >= len(utf8BOM) || (err != nil && len(buf) > 0)) {
			buf = bytes.TrimPrefix(buf, utf8BOM)
			first = false
		}
		if !first && !drain(false) {
			return nil
		}
		if err != nil {
			if err == io.EOF {
				break
			}
			return err
		}
	}
	buf = bytes.TrimPrefix(buf, utf8BOM)
	drain(true)
	return nil
}

// ------------------------------------------------------------------ client

func retryableStatus(status int) bool {
	switch status {
	case 429, 500, 502, 503, 504:
		return true
	}
	return false
}

func minDuration(a, b time.Duration) time.Duration {
	if a < b {
		return a
	}
	return b
}

func parseRetryAfter(header string, now time.Time) (time.Duration, bool) {
	header = strings.TrimSpace(header)
	if header == "" {
		return 0, false
	}
	if secs, err := strconv.ParseUint(header, 10, 32); err == nil {
		return minDuration(time.Duration(secs)*time.Second, MaxRetryAfter), true
	}
	if at, err := http.ParseTime(header); err == nil {
		d := at.Sub(now)
		if d < 0 {
			d = 0
		}
		return minDuration(d, MaxRetryAfter), true
	}
	return 0, false
}

// parseToolCall decodes raw arguments. An empty string means {}; anything that is not an object gives nil.
func parseToolCall(id, name, raw string) ToolCall {
	tc := ToolCall{ID: id, Name: name, RawArguments: raw}
	if raw == "" {
		tc.Arguments = map[string]any{}
		return tc
	}
	var v any
	if json.Unmarshal([]byte(raw), &v) == nil {
		if obj, ok := v.(map[string]any); ok {
			tc.Arguments = obj
		}
	}
	return tc
}

type toolDef struct {
	Type     string `json:"type"`
	Function struct {
		Name        string          `json:"name"`
		Description string          `json:"description"`
		Parameters  json.RawMessage `json:"parameters"`
	} `json:"function"`
}

type requestBody struct {
	Model       string    `json:"model"`
	Messages    []Message `json:"messages"`
	Stream      bool      `json:"stream"`
	Tools       []toolDef `json:"tools,omitempty"`
	Temperature *float64  `json:"temperature,omitempty"`
	MaxTokens   int       `json:"max_tokens,omitempty"`
}

func (c *Client) body(messages []Message, opts CallOptions, stream bool) ([]byte, error) {
	b := requestBody{Model: c.opts.Model, Messages: messages, Stream: stream, Temperature: opts.Temperature, MaxTokens: opts.MaxTokens}
	if b.Messages == nil {
		b.Messages = []Message{}
	}
	for _, t := range opts.Tools {
		var d toolDef
		d.Type = "function"
		d.Function.Name = t.Name
		d.Function.Description = t.Description
		d.Function.Parameters = t.Parameters
		if len(d.Function.Parameters) == 0 {
			d.Function.Parameters = json.RawMessage(`{"type":"object","properties":{}}`)
		}
		b.Tools = append(b.Tools, d)
	}
	return json.Marshal(b)
}

// roundTrip performs one request with retries. For non-streaming calls, read runs on the
// response body inside the attempt's timeout and the attempt is finished when read returns.
// For streaming calls the timeout only covers getting the response headers; read gets the
// response, and the returned release function ends the request.
func (c *Client) roundTrip(ctx context.Context, payload []byte, stream bool, read func(*http.Response) error) (release func(), err error) {
	url := strings.TrimRight(c.opts.BaseURL, "/") + "/v1/chat/completions"
	for attempt := 1; ; attempt++ {
		if ctx.Err() != nil {
			return nil, newError(CodeAborted, "request aborted")
		}
		actx, cancel := context.WithCancel(ctx)
		var timedOut atomic.Bool
		timer := time.AfterFunc(c.opts.Timeout, func() { timedOut.Store(true); cancel() })
		finish := func() { timer.Stop(); cancel() }
		classify := func(err error) *LlmError {
			if ctx.Err() != nil {
				return newError(CodeAborted, "request aborted")
			}
			if timedOut.Load() {
				return newError(CodeTimeout, "no response within %s", c.opts.Timeout)
			}
			return newError(CodeNetwork, "network error: %v", err)
		}

		backoff := 500 * time.Millisecond << (attempt - 1)
		var failure *LlmError

		req, rerr := http.NewRequestWithContext(actx, http.MethodPost, url, bytes.NewReader(payload))
		if rerr != nil {
			finish()
			return nil, newError(CodeNetwork, "bad request: %v", rerr)
		}
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+c.opts.APIKey)
		resp, derr := c.opts.HTTPClient.Do(req)
		switch {
		case derr != nil:
			failure = classify(derr)
		case resp.StatusCode >= 200 && resp.StatusCode < 300:
			if stream {
				timer.Stop()
				if rerr := read(resp); rerr != nil {
					resp.Body.Close()
					cancel()
					return nil, rerr
				}
				return func() { resp.Body.Close(); cancel() }, nil
			}
			rerr := read(resp)
			resp.Body.Close()
			if rerr == nil {
				finish()
				return func() {}, nil
			}
			var le *LlmError
			if errors.As(rerr, &le) && le.Code == CodeBadResponse {
				finish()
				return nil, le
			}
			failure = classify(rerr)
		default:
			text, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<16))
			resp.Body.Close()
			message := string(text)
			if len(message) > 200 {
				message = message[:200]
			}
			var env struct {
				Error *struct {
					Message string `json:"message"`
				} `json:"error"`
			}
			if json.Unmarshal(text, &env) == nil && env.Error != nil && env.Error.Message != "" {
				message = env.Error.Message
			}
			failure = &LlmError{Code: CodeHTTPError, Message: fmt.Sprintf("HTTP %d: %s", resp.StatusCode, message), Status: resp.StatusCode}
			if !retryableStatus(resp.StatusCode) {
				finish()
				return nil, failure
			}
			if d, ok := parseRetryAfter(resp.Header.Get("Retry-After"), time.Now()); ok {
				backoff = d
			}
		}
		finish()
		if failure.Code == CodeAborted || attempt > c.opts.MaxRetries {
			return nil, failure
		}
		if serr := c.opts.Sleep(ctx, backoff); serr != nil {
			return nil, newError(CodeAborted, "request aborted")
		}
	}
}

type wireToolCall struct {
	ID       string `json:"id"`
	Function struct {
		Name      string `json:"name"`
		Arguments string `json:"arguments"`
	} `json:"function"`
}

// Complete sends one non-streaming request, with retries.
func (c *Client) Complete(ctx context.Context, messages []Message, opts CallOptions) (*Completion, error) {
	payload, err := c.body(messages, opts, false)
	if err != nil {
		return nil, err
	}
	var out *Completion
	_, err = c.roundTrip(ctx, payload, false, func(resp *http.Response) error {
		raw, err := io.ReadAll(resp.Body)
		if err != nil {
			return err
		}
		var parsed struct {
			Choices []struct {
				Message *struct {
					Content   string         `json:"content"`
					ToolCalls []wireToolCall `json:"tool_calls"`
				} `json:"message"`
				FinishReason string `json:"finish_reason"`
			} `json:"choices"`
			Usage *Usage `json:"usage"`
		}
		if err := json.Unmarshal(raw, &parsed); err != nil {
			return newError(CodeBadResponse, "response is not valid JSON")
		}
		if len(parsed.Choices) == 0 || parsed.Choices[0].Message == nil {
			return newError(CodeBadResponse, "response has no choices[0].message")
		}
		ch := parsed.Choices[0]
		calls := []ToolCall{}
		for _, tc := range ch.Message.ToolCalls {
			calls = append(calls, parseToolCall(tc.ID, tc.Function.Name, tc.Function.Arguments))
		}
		out = &Completion{Content: ch.Message.Content, ToolCalls: calls, FinishReason: ch.FinishReason, Usage: parsed.Usage}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return out, nil
}

type streamSlot struct {
	id, name, args string
}

// Stream sends a streaming request. onText (may be nil) is called for every content fragment.
// The returned Completion holds the assembled message once the stream has ended.
func (c *Client) Stream(ctx context.Context, messages []Message, opts CallOptions, onText func(delta string)) (*Completion, error) {
	payload, err := c.body(messages, opts, true)
	if err != nil {
		return nil, err
	}
	var resp *http.Response
	release, err := c.roundTrip(ctx, payload, true, func(r *http.Response) error { resp = r; return nil })
	if err != nil {
		return nil, err
	}
	defer release()

	var content strings.Builder
	result := &Completion{}
	done := false
	slots := map[int]*streamSlot{}
	var failure error

	readErr := ParseSSE(resp.Body, func(ev Event) bool {
		if ev.Data == "[DONE]" {
			done = true
			return false
		}
		var chunk struct {
			Error *struct {
				Message string `json:"message"`
			} `json:"error"`
			Usage   *Usage `json:"usage"`
			Choices []struct {
				Delta struct {
					Content   string `json:"content"`
					ToolCalls []struct {
						Index    *int   `json:"index"`
						ID       string `json:"id"`
						Function struct {
							Name      string `json:"name"`
							Arguments string `json:"arguments"`
						} `json:"function"`
					} `json:"tool_calls"`
				} `json:"delta"`
				FinishReason string `json:"finish_reason"`
			} `json:"choices"`
		}
		if err := json.Unmarshal([]byte(ev.Data), &chunk); err != nil {
			failure = newError(CodeBadResponse, "stream event is not valid JSON")
			return false
		}
		if chunk.Error != nil {
			msg := chunk.Error.Message
			if msg == "" {
				msg = "stream error"
			}
			failure = newError(CodeStreamError, "%s", msg)
			return false
		}
		if chunk.Usage != nil {
			result.Usage = chunk.Usage
		}
		if len(chunk.Choices) == 0 {
			return true
		}
		ch := chunk.Choices[0]
		if ch.Delta.Content != "" {
			content.WriteString(ch.Delta.Content)
			if onText != nil {
				onText(ch.Delta.Content)
			}
		}
		for _, tc := range ch.Delta.ToolCalls {
			idx := 0
			if tc.Index != nil {
				idx = *tc.Index
			}
			if idx < 0 || idx > 1024 {
				failure = newError(CodeBadResponse, "tool call index %d out of range", idx)
				return false
			}
			s := slots[idx]
			if s == nil {
				s = &streamSlot{}
				slots[idx] = s
			}
			if tc.ID != "" {
				s.id = tc.ID
			}
			s.name += tc.Function.Name
			s.args += tc.Function.Arguments
		}
		if ch.FinishReason != "" {
			result.FinishReason = ch.FinishReason
		}
		return ctx.Err() == nil
	})

	if ctx.Err() != nil {
		return nil, newError(CodeAborted, "request aborted")
	}
	if failure != nil {
		return nil, failure
	}
	if readErr != nil {
		return nil, newError(CodeNetwork, "stream failed: %v", readErr)
	}
	if !done && result.FinishReason == "" {
		return nil, newError(CodeStreamTruncated, "stream ended before [DONE] or a finish_reason")
	}
	indexes := make([]int, 0, len(slots))
	for i := range slots {
		indexes = append(indexes, i)
	}
	sort.Ints(indexes)
	result.ToolCalls = []ToolCall{}
	for _, i := range indexes {
		s := slots[i]
		result.ToolCalls = append(result.ToolCalls, parseToolCall(s.id, s.name, s.args))
	}
	result.Content = content.String()
	return result, nil
}

// ------------------------------------------------------------------ agent

func marshalPlain(v any) string {
	var b bytes.Buffer
	enc := json.NewEncoder(&b)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(v); err != nil {
		return errorContent("result is not JSON-serializable: " + err.Error())
	}
	return strings.TrimSuffix(b.String(), "\n")
}

func errorContent(message string) string {
	return `{"error":` + marshalString(message) + `}`
}

func marshalString(s string) string {
	var b bytes.Buffer
	enc := json.NewEncoder(&b)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(s)
	return strings.TrimSuffix(b.String(), "\n")
}

// RunAgent runs the tool loop. It does not modify messages.
func RunAgent(ctx context.Context, client Completer, messages []Message, tools []Tool, opts AgentOptions) (*AgentResult, error) {
	maxSteps, maxOut := opts.MaxSteps, opts.MaxToolOutput
	if maxSteps <= 0 {
		maxSteps = DefaultMaxSteps
	}
	if maxOut <= 0 {
		maxOut = DefaultMaxToolOutput
	}
	byName := make(map[string]Tool, len(tools))
	for _, t := range tools {
		byName[t.Name] = t
	}
	history := append([]Message(nil), messages...)
	for step := 1; step <= maxSteps; step++ {
		reply, err := client.Complete(ctx, history, CallOptions{Tools: tools})
		if err != nil {
			return nil, err
		}
		assistant := Message{Role: "assistant", Content: reply.Content}
		for _, c := range reply.ToolCalls {
			assistant.ToolCalls = append(assistant.ToolCalls, MessageToolCall{ID: c.ID, Type: "function", Function: FunctionCall{Name: c.Name, Arguments: c.RawArguments}})
		}
		history = append(history, assistant)
		if len(reply.ToolCalls) == 0 {
			return &AgentResult{Content: reply.Content, Messages: history, Steps: step}, nil
		}
		for _, call := range reply.ToolCalls {
			history = append(history, Message{Role: "tool", ToolCallID: call.ID, Content: runTool(ctx, byName, call, maxOut)})
		}
	}
	return nil, newError(CodeMaxSteps, "no final answer after %d steps", maxSteps)
}

func runTool(ctx context.Context, byName map[string]Tool, call ToolCall, maxOut int) (content string) {
	tool, ok := byName[call.Name]
	switch {
	case !ok || tool.Fn == nil:
		content = errorContent("unknown tool: " + call.Name)
	case call.Arguments == nil:
		content = errorContent("invalid arguments: expected a JSON object")
	default:
		content = callTool(ctx, tool, call.Arguments)
	}
	if utf8.RuneCountInString(content) > maxOut {
		content = string([]rune(content)[:maxOut]) + TruncationMarker
	}
	return content
}

// callTool runs fn and turns errors and panics into the error JSON the model sees.
func callTool(ctx context.Context, tool Tool, args map[string]any) (content string) {
	defer func() {
		if r := recover(); r != nil {
			content = errorContent(fmt.Sprint(r))
		}
	}()
	result, err := tool.Fn(ctx, args)
	if err != nil {
		return errorContent(err.Error())
	}
	if s, ok := result.(string); ok {
		return s
	}
	return marshalPlain(result)
}

// ------------------------------------------------------------------ context

func defaultCount(m Message) int {
	return int(math.Ceil(float64(utf8.RuneCountInString(m.Content))/4)) + 4
}

// TrimToBudget returns a new slice. countTokens nil selects the default estimate.
func TrimToBudget(messages []Message, maxTokens int, countTokens func(Message) int) ([]Message, error) {
	if countTokens == nil {
		countTokens = defaultCount
	}
	var system []Message
	var units [][]Message
	for _, m := range messages {
		switch {
		case m.Role == "system":
			system = append(system, m)
		case m.Role == "tool" && len(units) > 0:
			units[len(units)-1] = append(units[len(units)-1], m)
		default:
			units = append(units, []Message{m})
		}
	}
	cost := func(list []Message) int {
		n := 0
		for _, m := range list {
			n += countTokens(m)
		}
		return n
	}
	used := cost(system)
	first := len(units) // index of the oldest kept unit
	for i := len(units) - 1; i >= 0; i-- {
		c := cost(units[i])
		if used+c > maxTokens {
			if i == len(units)-1 {
				return nil, newError(CodeContextTooLarge, "system prompt and latest message exceed the budget")
			}
			break
		}
		used += c
		first = i
	}
	out := append([]Message{}, system...)
	for _, u := range units[first:] {
		out = append(out, u...)
	}
	return out, nil
}

// ------------------------------------------------------------------ structured output

// balancedSlice finds the first balanced {...} or [...] that parses as JSON.
func balancedSlice(text string) (any, bool) {
	for start := 0; start < len(text); start++ {
		if text[start] != '{' && text[start] != '[' {
			continue
		}
		var stack []byte
		inString := false
	scan:
		for i := start; i < len(text); i++ {
			c := text[i]
			if inString {
				if c == '\\' {
					i++
				} else if c == '"' {
					inString = false
				}
				continue
			}
			switch c {
			case '"':
				inString = true
			case '{':
				stack = append(stack, '}')
			case '[':
				stack = append(stack, ']')
			case '}', ']':
				if len(stack) == 0 || stack[len(stack)-1] != c {
					break scan
				}
				stack = stack[:len(stack)-1]
				if len(stack) == 0 {
					var v any
					if json.Unmarshal([]byte(text[start:i+1]), &v) == nil {
						return v, true
					}
					break scan
				}
			}
		}
	}
	return nil, false
}

var fenceRE = regexp.MustCompile("(?is)```(?:json)?\\s*\\n?(.*?)```")

// ExtractJSON returns the JSON value found in model output (decoded like encoding/json into any).
func ExtractJSON(text string) (any, error) {
	trimmed := strings.TrimSpace(text)
	var v any
	if json.Unmarshal([]byte(trimmed), &v) == nil {
		return v, nil
	}
	for _, m := range fenceRE.FindAllStringSubmatch(trimmed, -1) {
		var block any
		if json.Unmarshal([]byte(strings.TrimSpace(m[1])), &block) == nil {
			return block, nil
		}
	}
	if found, ok := balancedSlice(trimmed); ok {
		return found, nil
	}
	return nil, newError(CodeNoJSON, "no JSON found in the model output")
}

// GenerateStructured asks for JSON and repairs invalid replies up to maxRepairs times.
func GenerateStructured(ctx context.Context, client Completer, messages []Message, validate func(value any) Validation, maxRepairs int) (*StructuredResult, error) {
	history := append([]Message(nil), messages...)
	var lastErrors []string
	for attempt := 1; attempt <= maxRepairs+1; attempt++ {
		reply, err := client.Complete(ctx, history, CallOptions{})
		if err != nil {
			return nil, err
		}
		var problems []string
		if value, jerr := ExtractJSON(reply.Content); jerr != nil {
			problems = []string{"the reply contained no JSON"}
		} else if res := validate(value); res.OK {
			return &StructuredResult{Value: res.Value, Attempts: attempt}, nil
		} else {
			problems = res.Errors
		}
		lastErrors = problems
		history = append(history,
			Message{Role: "assistant", Content: reply.Content},
			Message{Role: "user", Content: "Your previous reply was invalid: " + strings.Join(problems, "; ") + ". Reply with only the corrected JSON."})
	}
	return nil, newError(CodeInvalidOutput, "model output stayed invalid after %d repairs: %s", maxRepairs, strings.Join(lastErrors, "; "))
}
