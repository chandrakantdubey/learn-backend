// Package smtpmail builds MIME messages, delivers them over a raw SMTP
// conversation and retries failed deliveries. Do not use net/smtp or
// mime/multipart: writing the bytes is the exercise.
package smtpmail

import (
	"fmt"
	"sync"
	"time"
)

// Category classifies a MailError.
type Category string

const (
	Temporary Category = "temporary" // 4xx reply: try again later
	Permanent Category = "permanent" // 5xx reply: do not retry
	Network   Category = "network"   // connect, read, write, timeout, unexpected close
	Protocol  Category = "protocol"  // the server sent something that is not a reply
	Invalid   Category = "invalid"   // bad input, detected before any connection
)

// MailError is the only error type this package returns.
type MailError struct {
	Category Category
	Message  string
	Code     int // SMTP reply code, or 0 when there is none
}

func (e *MailError) Error() string { return e.Message }

// Retryable reports whether trying again later can succeed.
func (e *MailError) Retryable() bool { return e.Category == Temporary || e.Category == Network }

func mailErr(c Category, code int, format string, args ...any) *MailError {
	return &MailError{Category: c, Code: code, Message: fmt.Sprintf(format, args...)}
}

func invalid(format string, args ...any) *MailError { return mailErr(Invalid, 0, format, args...) }

// Address is a mailbox with an optional display name.
type Address struct {
	Name    string
	Address string
}

// Attachment is a file attached to a message. An empty ContentType means
// application/octet-stream.
type Attachment struct {
	Filename    string
	Content     []byte
	ContentType string
}

// Auth holds AUTH PLAIN credentials.
type Auth struct{ User, Pass string }

// Rejection is a recipient the server refused, or a recipient that could not
// be delivered. Code is 0 when no SMTP code applies.
type Rejection struct {
	Address string
	Code    int
	Message string
}

// SendResult is what SendMail returns on success.
type SendResult struct {
	Accepted []string
	Rejected []Rejection
	Response string // the final reply to the end of DATA, for example "250 OK queued"
}

// BuildOptions describes a message for BuildMessage. Text and HTML are
// pointers so that an empty body ("") can be told apart from a missing one.
// A zero Date means time.Now(); an empty MessageID means "generate one".
type BuildOptions struct {
	From        Address
	To          []Address
	Cc          []Address
	Subject     string
	Text        *string
	HTML        *string
	Attachments []Attachment
	Date        time.Time
	MessageID   string
}

// Ptr returns a pointer to s, for BuildOptions.Text and BuildOptions.HTML.
func Ptr(s string) *string { return &s }

// SendOptions describes one SMTP delivery. From and To are bare envelope
// addresses. An empty HeloName means "localhost", a zero Timeout means 5s.
type SendOptions struct {
	Host     string
	Port     int
	From     string
	To       []string
	Message  string
	Auth     *Auth
	HeloName string
	Timeout  time.Duration // per awaited reply
}

// Job is one message for the queue.
type Job struct {
	From    string
	To      []string
	Message string
}

// DeliveryResult is the outcome of MailQueue.Deliver. Status is "sent",
// "partial" or "failed". Delivered and Failed are never nil.
type DeliveryResult struct {
	Status    string
	Attempts  int
	Delivered []string
	Failed    []Rejection
}

// Stats counts finished deliveries by status.
type Stats struct{ Sent, Partial, Failed int }

// QueueOptions configures NewMailQueue. Zero values mean: MaxAttempts 5,
// Backoff 1s * 2^(attempt-1), Sleep time.Sleep.
type QueueOptions struct {
	Send        func(Job) (SendResult, error)
	MaxAttempts int
	Backoff     func(attempt int) time.Duration
	Sleep       func(time.Duration)
}

// MailQueue retries deliveries. It is safe for concurrent use.
type MailQueue struct {
	send        func(Job) (SendResult, error)
	maxAttempts int
	backoff     func(int) time.Duration
	sleep       func(time.Duration)

	mu    sync.Mutex
	stats Stats
}

// NewMailQueue applies the defaults described on QueueOptions.
func NewMailQueue(o QueueOptions) *MailQueue {
	q := &MailQueue{send: o.Send, maxAttempts: o.MaxAttempts, backoff: o.Backoff, sleep: o.Sleep}
	if q.maxAttempts <= 0 {
		q.maxAttempts = 5
	}
	if q.backoff == nil {
		q.backoff = func(attempt int) time.Duration { return time.Second << (attempt - 1) }
	}
	if q.sleep == nil {
		q.sleep = time.Sleep
	}
	return q
}

// FormatDate renders t in UTC as an RFC 5322 date: Tue, 14 Nov 2023 22:13:20 +0000.
func FormatDate(t time.Time) string {
	return t.UTC().Format("Mon, 02 Jan 2006 15:04:05 +0000")
}

// EncodeHeader returns ASCII text unchanged. Other text becomes RFC 2047
// words joined with "\r\n ", each word at most 75 characters. A CR or LF is
// an Invalid error.
func EncodeHeader(value string) (string, error) {
	panic("TODO: EncodeHeader")
}

// FormatAddress returns `Name <address>` or just the address. It validates
// the address and returns an Invalid *MailError for anything unsafe.
func FormatAddress(a Address) (string, error) {
	panic("TODO: FormatAddress")
}

// BuildMessage returns the complete message with CRLF line endings.
func BuildMessage(o BuildOptions) (string, error) {
	panic("TODO: BuildMessage")
}

// DotStuff normalizes line endings to CRLF, doubles a leading "." on every
// line and makes sure the result ends with CRLF.
func DotStuff(message string) string {
	panic("TODO: DotStuff")
}

// SendMail delivers one message over SMTP and always tries to send QUIT and
// close the connection.
func SendMail(o SendOptions) (SendResult, error) {
	panic("TODO: SendMail")
}

// Deliver sends the job, retrying temporary failures. It never returns an
// error: delivery problems are reported in the result.
func (q *MailQueue) Deliver(job Job) DeliveryResult {
	panic("TODO: MailQueue.Deliver")
}

// Stats returns a snapshot of the counters.
func (q *MailQueue) Stats() Stats {
	panic("TODO: MailQueue.Stats")
}
