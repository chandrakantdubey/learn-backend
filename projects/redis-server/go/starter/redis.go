// Package redisserver is a small Redis-compatible server: a RESP2 parser and
// encoders, an in-memory keyspace with expiry, and a TCP server.
package redisserver

import (
	"context"
	"net"
	"sync"
)

const (
	maxBulk   = 512 * 1024 * 1024
	maxArray  = 1_048_576
	maxInline = 64 * 1024
)

// Fixed replies.
const (
	WrongType = "-WRONGTYPE Operation against a key holding the wrong kind of value\r\n"
	NotInt    = "-ERR value is not an integer or out of range\r\n"
	Syntax    = "-ERR syntax error\r\n"
	// NilBulk is the nil bulk string.
	NilBulk = "$-1\r\n"
)

// ProtocolError reports malformed RESP input. Its text starts with "Protocol error".
type ProtocolError struct{ Msg string }

func (e *ProtocolError) Error() string { return "Protocol error: " + e.Msg }

// RespParser parses a byte stream into commands. The zero value is ready to use.
type RespParser struct {
	buf []byte
}

// Push adds bytes and returns the commands they completed. Each command is a
// list of strings. Incomplete input stays buffered. Malformed input returns a
// *ProtocolError.
func (p *RespParser) Push(chunk []byte) ([][]string, error) {
	panic("TODO: RespParser.Push")
}

// Simple encodes a status reply: +s CRLF.
func Simple(s string) string { panic("TODO: Simple") }

// Error encodes an error reply: -s CRLF.
func Error(s string) string { panic("TODO: Error") }

// Integer encodes an integer reply: :n CRLF.
func Integer(n int64) string { panic("TODO: Integer") }

// Bulk encodes a bulk string. The length counts bytes.
func Bulk(s string) string { panic("TODO: Bulk") }

// BulkOrNil encodes s when ok is true and the nil bulk otherwise.
func BulkOrNil(s string, ok bool) string { panic("TODO: BulkOrNil") }

// Array encodes an array of already-encoded replies.
func Array(items []string) string { panic("TODO: Array") }

type kind string

const (
	kString kind = "string"
	kList   kind = "list"
	kHash   kind = "hash"
)

// hash keeps insertion order, because HGETALL returns fields in that order.
type hash struct {
	order  []string
	values map[string]string
}

// entry is one key. expiresAt (ms) only counts when hasExpiry is set.
type entry struct {
	kind      kind
	str       string
	list      []string
	hash      *hash
	expiresAt int64
	hasExpiry bool
}

// Store is the keyspace. It is safe for concurrent use.
type Store struct {
	mu    sync.Mutex // Execute is called from many connection goroutines
	now   func() int64
	data  map[string]*entry
	order []string // insertion order of keys, for KEYS
}

// NewStore returns an empty store. now returns the time in milliseconds;
// nil means the wall clock (time.Now().UnixMilli()).
func NewStore(now func() int64) *Store {
	panic("TODO: NewStore")
}

// Execute runs one command (args[0] is the name) and returns the encoded reply.
func (s *Store) Execute(args []string) string {
	panic("TODO: Store.Execute")
}

// Serve accepts connections on ln and serves them until ctx is cancelled or
// the listener fails. It closes ln and every open connection, waits for the
// connection goroutines, and returns. now is the clock in milliseconds (nil: wall clock).
func Serve(ctx context.Context, ln net.Listener, now func() int64) error {
	panic("TODO: Serve")
}
