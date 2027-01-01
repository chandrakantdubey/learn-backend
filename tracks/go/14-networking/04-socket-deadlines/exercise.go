package lesson

import (
	"errors"
	"net"
	"time"
)

var (
	// ErrDeadline: the deadline passed before the operation finished.
	ErrDeadline = errors.New("deadline exceeded")
	// ErrReset: the peer reset the connection (RST).
	ErrReset = errors.New("connection reset by peer")
	// ErrLineTooLong: a line exceeded maxLen before its newline arrived.
	ErrLineTooLong = errors.New("line too long")
)

// ClosedError means the peer closed the connection (EOF).
// Partial holds the bytes received before it (empty if none).
type ClosedError struct {
	Partial []byte
}

func (e *ClosedError) Error() string { return "peer closed the connection" }

// Deadline is a point in time after which work must stop. Its clock is injectable.
type Deadline struct {
	// add fields
}

// NewDeadline returns a deadline d from now. A nil now means time.Now.
func NewDeadline(d time.Duration, now func() time.Time) Deadline {
	panic("TODO")
}

// Remaining is the time left, never negative.
func (d Deadline) Remaining() time.Duration { panic("TODO") }

// Expired reports whether no time is left.
func (d Deadline) Expired() bool { panic("TODO") }

// Child returns a sub-budget of at most max that never outlives d.
func (d Deadline) Child(max time.Duration) Deadline { panic("TODO") }

// Reader wraps a connection and buffers what it receives.
type Reader struct {
	// add fields
}

func NewReader(conn net.Conn) *Reader { panic("TODO") }

// ReadExactly returns exactly n bytes.
func (r *Reader) ReadExactly(n int, d Deadline) ([]byte, error) { panic("TODO") }

// ReadLine returns one line without its LF or CRLF terminator.
func (r *Reader) ReadLine(d Deadline, maxLen int) (string, error) { panic("TODO") }

// WriteAll writes all of data before the deadline.
func WriteAll(conn net.Conn, data []byte, d Deadline) error { panic("TODO") }

// Connect dials addr within the deadline.
func Connect(addr string, d Deadline) (net.Conn, error) { panic("TODO") }

// Request connects, writes payload, reads one line and closes, all within one deadline.
func Request(addr string, payload []byte, d Deadline) (string, error) { panic("TODO") }
