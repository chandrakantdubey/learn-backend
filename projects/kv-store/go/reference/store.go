// Package kvstore is a crash-safe key-value store on one append-only log.
//
// Record (big-endian): crc32 u32 | keyLen u32 | valueLen i32 | key | value.
// The crc covers everything after itself. valueLen -1 is a tombstone.
package kvstore

import (
	"encoding/binary"
	"errors"
	"hash/crc32"
	"os"
	"path/filepath"
	"sort"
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

type entry struct {
	valueOffset int64
	valueLen    int
	recordLen   int64
}

// Store is safe for concurrent use.
type Store struct {
	mu       sync.RWMutex
	path     string
	f        *os.File
	index    map[string]entry
	size     int64
	garbage  int64
	sync     bool
	recovery Recovery
	closed   bool
}

func encodeRecord(key string, value []byte, tombstone bool) []byte {
	buf := make([]byte, headerSize+len(key)+len(value))
	binary.BigEndian.PutUint32(buf[4:], uint32(len(key)))
	valueLen := int32(len(value))
	if tombstone {
		valueLen = -1
	}
	binary.BigEndian.PutUint32(buf[8:], uint32(valueLen))
	copy(buf[headerSize:], key)
	copy(buf[headerSize+len(key):], value)
	binary.BigEndian.PutUint32(buf, crc32.ChecksumIEEE(buf[4:]))
	return buf
}

// scan rebuilds the index and returns the offset of the first bad record.
func scan(f *os.File, fileSize int64) (index map[string]entry, validEnd, garbage int64, err error) {
	index = map[string]entry{}
	header := make([]byte, headerSize)
	for validEnd+headerSize <= fileSize {
		if _, err = f.ReadAt(header, validEnd); err != nil {
			return index, validEnd, garbage, nil
		}
		keyLen := binary.BigEndian.Uint32(header[4:])
		valLen := int32(binary.BigEndian.Uint32(header[8:]))
		if keyLen == 0 || keyLen > MaxKeyBytes || valLen < -1 || valLen > MaxValueBytes {
			break
		}
		bodyLen := int64(keyLen)
		if valLen > 0 {
			bodyLen += int64(valLen)
		}
		total := headerSize + bodyLen
		if validEnd+total > fileSize {
			break
		}
		body := make([]byte, bodyLen)
		if _, err = f.ReadAt(body, validEnd+headerSize); err != nil {
			return index, validEnd, garbage, nil
		}
		sum := crc32.Update(crc32.ChecksumIEEE(header[4:]), crc32.IEEETable, body)
		if sum != binary.BigEndian.Uint32(header) {
			break
		}
		key := string(body[:keyLen])
		if prev, ok := index[key]; ok {
			garbage += prev.recordLen
		}
		if valLen == -1 {
			delete(index, key)
			garbage += total
		} else {
			index[key] = entry{validEnd + headerSize + int64(keyLen), int(valLen), total}
		}
		validEnd += total
	}
	return index, validEnd, garbage, nil
}

// Open opens or creates the store in dir.
func Open(dir string, opts Options) (*Store, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	path := filepath.Join(dir, "data.log")
	if err := os.Remove(path + ".compact"); err != nil && !os.IsNotExist(err) {
		return nil, err
	}
	f, err := os.OpenFile(path, os.O_RDWR|os.O_CREATE, 0o644)
	if err != nil {
		return nil, err
	}
	info, err := f.Stat()
	if err != nil {
		f.Close()
		return nil, err
	}
	index, validEnd, garbage, err := scan(f, info.Size())
	if err == nil && validEnd != info.Size() {
		err = f.Truncate(validEnd)
	}
	if err != nil {
		f.Close()
		return nil, err
	}
	return &Store{
		path: path, f: f, index: index, size: validEnd, garbage: garbage, sync: opts.SyncWrites,
		recovery: Recovery{TruncatedBytes: info.Size() - validEnd},
	}, nil
}

// Recovery reports how many trailing bytes Open truncated.
func (s *Store) Recovery() Recovery { return s.recovery }

func checkKey(key string) error {
	if len(key) == 0 || len(key) > MaxKeyBytes {
		return ErrInvalidKey
	}
	return nil
}

func (s *Store) append(record []byte) (int64, error) {
	at := s.size
	if _, err := s.f.WriteAt(record, at); err != nil {
		return 0, err
	}
	if s.sync {
		if err := s.f.Sync(); err != nil {
			return 0, err
		}
	}
	s.size += int64(len(record))
	return at, nil
}

// Set stores value under key. A nil or empty value is a valid empty value.
func (s *Store) Set(key string, value []byte) error {
	if err := checkKey(key); err != nil {
		return err
	}
	if len(value) > MaxValueBytes {
		return ErrValueTooLarge
	}
	record := encodeRecord(key, value, false)
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return ErrClosed
	}
	at, err := s.append(record)
	if err != nil {
		return err
	}
	if prev, ok := s.index[key]; ok {
		s.garbage += prev.recordLen
	}
	s.index[key] = entry{at + headerSize + int64(len(key)), len(value), int64(len(record))}
	return nil
}

// Get returns a copy of the value read from the file.
func (s *Store) Get(key string) (value []byte, ok bool, err error) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if s.closed {
		return nil, false, ErrClosed
	}
	e, ok := s.index[key]
	if !ok {
		return nil, false, nil
	}
	value = make([]byte, e.valueLen)
	if e.valueLen > 0 {
		if _, err := s.f.ReadAt(value, e.valueOffset); err != nil {
			return nil, false, err
		}
	}
	return value, true, nil
}

// Delete appends a tombstone if the key exists and reports whether it did.
func (s *Store) Delete(key string) (bool, error) {
	if err := checkKey(key); err != nil {
		return false, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return false, ErrClosed
	}
	prev, ok := s.index[key]
	if !ok {
		return false, nil
	}
	record := encodeRecord(key, nil, true)
	if _, err := s.append(record); err != nil {
		return false, err
	}
	s.garbage += prev.recordLen + int64(len(record))
	delete(s.index, key)
	return true, nil
}

// Has reports whether key is live.
func (s *Store) Has(key string) bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	_, ok := s.index[key]
	return ok
}

// Keys returns the live keys, sorted.
func (s *Store) Keys() []string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	keys := make([]string, 0, len(s.index))
	for k := range s.index {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

// Len is the number of live keys.
func (s *Store) Len() int {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return len(s.index)
}

// Stats returns the current statistics.
func (s *Store) Stats() Stats {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return Stats{LiveKeys: len(s.index), FileBytes: s.size, GarbageBytes: s.garbage}
}

// Compact rewrites the live records into a new file and renames it over the log.
func (s *Store) Compact() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return ErrClosed
	}
	tmpPath := s.path + ".compact"
	out, err := os.Create(tmpPath)
	if err != nil {
		return err
	}
	fail := func(err error) error {
		out.Close()
		os.Remove(tmpPath)
		return err
	}
	newIndex := make(map[string]entry, len(s.index))
	var pos int64
	for key, e := range s.index {
		value := make([]byte, e.valueLen)
		if e.valueLen > 0 {
			if _, err := s.f.ReadAt(value, e.valueOffset); err != nil {
				return fail(err)
			}
		}
		record := encodeRecord(key, value, false)
		if _, err := out.WriteAt(record, pos); err != nil {
			return fail(err)
		}
		newIndex[key] = entry{pos + headerSize + int64(len(key)), e.valueLen, int64(len(record))}
		pos += int64(len(record))
	}
	if err := out.Sync(); err != nil {
		return fail(err)
	}
	if err := out.Close(); err != nil {
		os.Remove(tmpPath)
		return err
	}
	if err := os.Rename(tmpPath, s.path); err != nil {
		os.Remove(tmpPath)
		return err
	}
	s.f.Close()
	f, err := os.OpenFile(s.path, os.O_RDWR, 0o644)
	if err != nil {
		s.closed = true
		return err
	}
	s.f, s.index, s.size, s.garbage = f, newIndex, pos, 0
	return nil
}

// Close closes the store. Closing twice is fine.
func (s *Store) Close() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return nil
	}
	s.closed = true
	return s.f.Close()
}
