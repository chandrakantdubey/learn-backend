// Package kvstore is a crash-safe key-value store on one append-only log.
//
// Record (big-endian): crc32 u32 | keyLen u32 | valueLen i32 | key | value.
// The crc covers everything after itself. valueLen -1 is a tombstone.
package kvstore

import (
	"errors"
	"os"
	"sync"
)

const (
	// MaxKeyBytes is the largest key, in bytes.
	MaxKeyBytes = 1024
	// MaxValueBytes is the largest value, in bytes.
	MaxValueBytes = 16 * 1024 * 1024
	headerSize    = 12
)

var (
	// ErrClosed is returned by every operation on a closed store.
	ErrClosed = errors.New("store is closed")
	// ErrInvalidKey is returned for an empty key or one over MaxKeyBytes.
	ErrInvalidKey = errors.New("key must be 1-1024 bytes")
	// ErrValueTooLarge is returned for a value over MaxValueBytes.
	ErrValueTooLarge = errors.New("value too large")
)

// Options configures Open.
type Options struct {
	// SyncWrites makes every write fsync before it returns.
	SyncWrites bool
}

// Recovery describes what Open cut from the end of the file.
type Recovery struct {
	TruncatedBytes int64
}

// Stats describes the store. GarbageBytes counts records that are no longer
// reachable: old versions, tombstones and the records they killed.
type Stats struct {
	LiveKeys     int
	FileBytes    int64
	GarbageBytes int64
}

// Store is safe for concurrent use. Add the fields you need (file handle,
// index, next append offset, mutex, ...).
type Store struct {
	mu sync.RWMutex
	f  *os.File
}

// Open opens or creates the store in dir: create dir, delete a leftover
// data.log.compact, scan data.log and truncate it at the first bad record.
func Open(dir string, opts Options) (*Store, error) {
	panic("TODO: Open")
}

// Recovery reports how many trailing bytes Open truncated.
func (s *Store) Recovery() Recovery {
	panic("TODO: Recovery")
}

// Set stores value under key. A nil or empty value is a valid empty value.
// Invalid input returns ErrInvalidKey or ErrValueTooLarge; a closed store returns ErrClosed.
func (s *Store) Set(key string, value []byte) error {
	panic("TODO: Set")
}

// Get returns a copy of the value, read from the file. ok is false for a missing key.
func (s *Store) Get(key string) (value []byte, ok bool, err error) {
	panic("TODO: Get")
}

// Delete appends a tombstone if the key exists and reports whether it did.
func (s *Store) Delete(key string) (bool, error) {
	panic("TODO: Delete")
}

// Has reports whether key is live.
func (s *Store) Has(key string) bool {
	panic("TODO: Has")
}

// Keys returns the live keys, sorted.
func (s *Store) Keys() []string {
	panic("TODO: Keys")
}

// Len is the number of live keys.
func (s *Store) Len() int {
	panic("TODO: Len")
}

// Stats returns the current statistics.
func (s *Store) Stats() Stats {
	panic("TODO: Stats")
}

// Compact rewrites the live records into a new file, fsyncs it and renames it
// over data.log. The store keeps serving reads and writes afterwards.
func (s *Store) Compact() error {
	panic("TODO: Compact")
}

// Close closes the store. Closing twice is fine.
func (s *Store) Close() error {
	panic("TODO: Close")
}
