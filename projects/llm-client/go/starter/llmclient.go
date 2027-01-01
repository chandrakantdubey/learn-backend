package llmclient

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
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

// ParseSSE reads a server-sent events stream from r and calls yield for every dispatched event,
// in order. It stops early, without error, when yield returns false. It returns the first read
// error other than io.EOF.
func ParseSSE(r io.Reader, yield func(Event) bool) error {
	panic("TODO: ParseSSE")
}

// Complete sends one non-streaming request, with retries.
func (c *Client) Complete(ctx context.Context, messages []Message, opts CallOptions) (*Completion, error) {
	panic("TODO: Complete")
}

// Stream sends a streaming request. onText (may be nil) is called for every content fragment.
// The returned Completion holds the assembled message once the stream has ended.
func (c *Client) Stream(ctx context.Context, messages []Message, opts CallOptions, onText func(delta string)) (*Completion, error) {
	panic("TODO: Stream")
}

// RunAgent runs the tool loop. It does not modify messages.
func RunAgent(ctx context.Context, client Completer, messages []Message, tools []Tool, opts AgentOptions) (*AgentResult, error) {
	panic("TODO: RunAgent")
}

// TrimToBudget returns a new slice. countTokens nil selects the default estimate.
func TrimToBudget(messages []Message, maxTokens int, countTokens func(Message) int) ([]Message, error) {
	panic("TODO: TrimToBudget")
}

// ExtractJSON returns the JSON value found in model output (decoded like encoding/json into any).
func ExtractJSON(text string) (any, error) {
	panic("TODO: ExtractJSON")
}

// GenerateStructured asks for JSON and repairs invalid replies up to maxRepairs times.
func GenerateStructured(ctx context.Context, client Completer, messages []Message, validate func(value any) Validation, maxRepairs int) (*StructuredResult, error) {
	panic("TODO: GenerateStructured")
}
