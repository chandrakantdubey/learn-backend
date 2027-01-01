// Package redisserver is a small Redis-compatible server: a RESP2 parser and
// encoders, an in-memory keyspace with expiry, and a TCP server.
package redisserver

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"net"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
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

// Push adds bytes and returns the commands they completed. Incomplete input stays buffered.
func (p *RespParser) Push(chunk []byte) ([][]string, error) {
	p.buf = append(p.buf, chunk...)
	var commands [][]string
	pos := 0
	for {
		args, next, ok, err := p.parseCommand(pos)
		if err != nil {
			return nil, err
		}
		if !ok {
			break
		}
		pos = next
		if len(args) > 0 {
			commands = append(commands, args)
		}
	}
	p.buf = append([]byte(nil), p.buf[pos:]...)
	return commands, nil
}

func (p *RespParser) line(pos int) (text string, next int, ok bool) {
	end := bytes.Index(p.buf[pos:], []byte("\r\n"))
	if end < 0 {
		return "", 0, false
	}
	return string(p.buf[pos : pos+end]), pos + end + 2, true
}

func isDigits(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

func (p *RespParser) parseCommand(pos int) (args []string, next int, ok bool, err error) {
	buf := p.buf
	if pos >= len(buf) {
		return nil, 0, false, nil
	}
	if buf[pos] != '*' {
		text, next, found := p.line(pos)
		if !found {
			if len(buf)-pos > maxInline {
				return nil, 0, false, &ProtocolError{"too big inline request"}
			}
			return nil, 0, false, nil
		}
		return strings.Fields(text), next, true, nil
	}
	header, cursor, found := p.line(pos)
	if !found {
		return nil, 0, false, nil
	}
	countText := header[1:]
	neg := strings.HasPrefix(countText, "-")
	if !isDigits(strings.TrimPrefix(countText, "-")) {
		return nil, 0, false, &ProtocolError{"invalid multibulk length"}
	}
	count, perr := strconv.Atoi(countText)
	if perr != nil && !neg {
		return nil, 0, false, &ProtocolError{"invalid multibulk length"} // overflow
	}
	if neg || count <= 0 {
		return nil, cursor, true, nil
	}
	if count > maxArray {
		return nil, 0, false, &ProtocolError{"invalid multibulk length"}
	}
	args = make([]string, 0, min(count, 1024))
	for i := 0; i < count; i++ {
		if cursor >= len(buf) {
			return nil, 0, false, nil
		}
		if buf[cursor] != '$' {
			return nil, 0, false, &ProtocolError{fmt.Sprintf("expected '$', got '%c'", buf[cursor])}
		}
		lenText, start, found := p.line(cursor)
		if !found {
			return nil, 0, false, nil
		}
		lenText = lenText[1:]
		if !isDigits(lenText) {
			return nil, 0, false, &ProtocolError{"invalid bulk length"}
		}
		length, perr := strconv.Atoi(lenText)
		if perr != nil || length > maxBulk {
			return nil, 0, false, &ProtocolError{"invalid bulk length"}
		}
		if len(buf) < start+length+2 {
			return nil, 0, false, nil
		}
		args = append(args, string(buf[start:start+length]))
		cursor = start + length + 2
	}
	return args, cursor, true, nil
}

// Simple encodes a status reply.
func Simple(s string) string { return "+" + s + "\r\n" }

// Error encodes an error reply.
func Error(s string) string { return "-" + s + "\r\n" }

// Integer encodes an integer reply.
func Integer(n int64) string { return ":" + strconv.FormatInt(n, 10) + "\r\n" }

// Bulk encodes a bulk string. The length counts bytes.
func Bulk(s string) string { return "$" + strconv.Itoa(len(s)) + "\r\n" + s + "\r\n" }

// BulkOrNil encodes s when ok is true and the nil bulk otherwise.
func BulkOrNil(s string, ok bool) string {
	if !ok {
		return NilBulk
	}
	return Bulk(s)
}

// Array encodes an array of already-encoded replies.
func Array(items []string) string {
	return "*" + strconv.Itoa(len(items)) + "\r\n" + strings.Join(items, "")
}

// ---------------------------------------------------------------- keyspace

type kind string

const (
	kString kind = "string"
	kList   kind = "list"
	kHash   kind = "hash"
)

type hash struct {
	order  []string
	values map[string]string
}

type entry struct {
	kind      kind
	str       string
	list      []string
	hash      *hash
	expiresAt int64
	hasExpiry bool
}

func (e *entry) empty() bool {
	return (e.kind == kList && len(e.list) == 0) || (e.kind == kHash && len(e.hash.order) == 0)
}

type command struct {
	min, max int // max < 0: no limit
	run      func(args []string) string
}

// Store is the keyspace. It is safe for concurrent use.
type Store struct {
	mu       sync.Mutex
	now      func() int64
	data     map[string]*entry
	order    []string // insertion order of keys, for KEYS
	commands map[string]command
}

// NewStore returns an empty store. now returns the time in milliseconds;
// nil means the wall clock.
func NewStore(now func() int64) *Store {
	if now == nil {
		now = func() int64 { return time.Now().UnixMilli() }
	}
	s := &Store{now: now, data: map[string]*entry{}}
	s.commands = map[string]command{
		"ping": {0, 1, func(a []string) string {
			if len(a) == 0 {
				return Simple("PONG")
			}
			return Bulk(a[0])
		}},
		"echo":     {1, 1, func(a []string) string { return Bulk(a[0]) }},
		"set":      {2, -1, s.set},
		"get":      {1, 1, s.get},
		"del":      {1, -1, s.del},
		"exists":   {1, -1, s.exists},
		"incr":     {1, 1, func(a []string) string { return s.incr(a[0], 1, true) }},
		"decr":     {1, 1, func(a []string) string { return s.incr(a[0], -1, true) }},
		"incrby":   {2, 2, func(a []string) string { n, ok := parseInt(a[1]); return s.incr(a[0], n, ok) }},
		"append":   {2, 2, s.appendCmd},
		"strlen":   {1, 1, s.strlen},
		"mget":     {1, -1, s.mget},
		"mset":     {2, -1, s.mset},
		"expire":   {2, 2, func(a []string) string { n, ok := parseInt(a[1]); return s.expire(a[0], n, ok, 1000) }},
		"pexpire":  {2, 2, func(a []string) string { n, ok := parseInt(a[1]); return s.expire(a[0], n, ok, 1) }},
		"ttl":      {1, 1, func(a []string) string { return s.ttl(a[0], true) }},
		"pttl":     {1, 1, func(a []string) string { return s.ttl(a[0], false) }},
		"persist":  {1, 1, s.persist},
		"type":     {1, 1, s.typeCmd},
		"keys":     {1, 1, s.keys},
		"dbsize":   {0, 0, func([]string) string { return Integer(int64(len(s.liveKeys()))) }},
		"flushall": {0, 0, func([]string) string { s.data, s.order = map[string]*entry{}, nil; return Simple("OK") }},
		"lpush":    {2, -1, func(a []string) string { return s.push(a[0], a[1:], true) }},
		"rpush":    {2, -1, func(a []string) string { return s.push(a[0], a[1:], false) }},
		"lpop":     {1, 1, func(a []string) string { return s.pop(a[0], true) }},
		"rpop":     {1, 1, func(a []string) string { return s.pop(a[0], false) }},
		"llen":     {1, 1, s.llen},
		"lrange":   {3, 3, s.lrange},
		"hset":     {3, -1, s.hset},
		"hget":     {2, 2, s.hget},
		"hgetall":  {1, 1, s.hgetall},
		"hdel":     {2, -1, s.hdel},
		"hlen":     {1, 1, s.hlen},
	}
	return s
}

// Execute runs one command and returns the encoded reply.
func (s *Store) Execute(args []string) string {
	name := strings.ToLower(args[0])
	cmd, ok := s.commands[name]
	if !ok {
		return Error("ERR unknown command '" + args[0] + "'")
	}
	argc := len(args) - 1
	if argc < cmd.min || (cmd.max >= 0 && argc > cmd.max) {
		return Error("ERR wrong number of arguments for '" + name + "' command")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	return cmd.run(args[1:])
}

func parseInt(text string) (int64, bool) {
	if !isDigits(strings.TrimPrefix(text, "-")) {
		return 0, false
	}
	n, err := strconv.ParseInt(text, 10, 64)
	return n, err == nil
}

func (s *Store) entry(key string) *entry {
	e, ok := s.data[key]
	if ok && e.hasExpiry && e.expiresAt <= s.now() {
		s.remove(key)
		return nil
	}
	return e
}

func (s *Store) put(key string, e *entry) {
	if _, ok := s.data[key]; !ok {
		s.order = append(s.order, key)
	}
	s.data[key] = e
}

func (s *Store) remove(key string) {
	delete(s.data, key)
	for i, k := range s.order {
		if k == key {
			s.order = append(s.order[:i], s.order[i+1:]...)
			break
		}
	}
}

// typed returns the live entry of the given kind. wrong reports a different kind.
func (s *Store) typed(key string, k kind) (e *entry, wrong bool) {
	e = s.entry(key)
	if e != nil && e.kind != k {
		return nil, true
	}
	return e, false
}

func (s *Store) cleanup(key string, e *entry) {
	if e != nil && e.empty() {
		s.remove(key)
	}
}

func (s *Store) liveKeys() []string {
	var keys []string
	for _, k := range append([]string(nil), s.order...) {
		if s.entry(k) != nil {
			keys = append(keys, k)
		}
	}
	return keys
}

func (s *Store) set(args []string) string {
	key, value := args[0], args[1]
	var ttl int64
	var hasTTL, nx, xx bool
	opts := args[2:]
	for i := 0; i < len(opts); i++ {
		switch o := strings.ToUpper(opts[i]); {
		case o == "NX":
			nx = true
		case o == "XX":
			xx = true
		case (o == "EX" || o == "PX") && i+1 < len(opts):
			i++
			n, ok := parseInt(opts[i])
			if !ok || n <= 0 {
				return Error("ERR invalid expire time in 'set' command")
			}
			if o == "EX" {
				if n > (1<<63-1)/1000 {
					return Error("ERR invalid expire time in 'set' command")
				}
				n *= 1000
			}
			ttl, hasTTL = n, true
		default:
			return Syntax
		}
	}
	if nx && xx {
		return Syntax
	}
	exists := s.entry(key) != nil
	if (nx && exists) || (xx && !exists) {
		return NilBulk
	}
	e := &entry{kind: kString, str: value}
	if hasTTL {
		e.hasExpiry, e.expiresAt = true, s.now()+ttl
	}
	s.put(key, e)
	return Simple("OK")
}

func (s *Store) get(args []string) string {
	e, wrong := s.typed(args[0], kString)
	if wrong {
		return WrongType
	}
	if e == nil {
		return NilBulk
	}
	return Bulk(e.str)
}

func (s *Store) del(keys []string) string {
	var n int64
	for _, k := range keys {
		if s.entry(k) != nil {
			s.remove(k)
			n++
		}
	}
	return Integer(n)
}

func (s *Store) exists(keys []string) string {
	var n int64
	for _, k := range keys {
		if s.entry(k) != nil {
			n++
		}
	}
	return Integer(n)
}

func (s *Store) incr(key string, by int64, valid bool) string {
	if !valid {
		return NotInt
	}
	e, wrong := s.typed(key, kString)
	if wrong {
		return WrongType
	}
	var current int64
	if e != nil {
		n, ok := parseInt(e.str)
		if !ok {
			return NotInt
		}
		current = n
	}
	if (by > 0 && current > (1<<63-1)-by) || (by < 0 && current < -(1<<63)-by) {
		return NotInt
	}
	current += by
	if e != nil {
		e.str = strconv.FormatInt(current, 10)
	} else {
		s.put(key, &entry{kind: kString, str: strconv.FormatInt(current, 10)})
	}
	return Integer(current)
}

func (s *Store) appendCmd(args []string) string {
	e, wrong := s.typed(args[0], kString)
	if wrong {
		return WrongType
	}
	if e == nil {
		e = &entry{kind: kString}
		s.put(args[0], e)
	}
	e.str += args[1]
	return Integer(int64(len(e.str)))
}

func (s *Store) strlen(args []string) string {
	e, wrong := s.typed(args[0], kString)
	if wrong {
		return WrongType
	}
	if e == nil {
		return Integer(0)
	}
	return Integer(int64(len(e.str)))
}

func (s *Store) mget(keys []string) string {
	items := make([]string, len(keys))
	for i, k := range keys {
		if e := s.entry(k); e != nil && e.kind == kString {
			items[i] = Bulk(e.str)
		} else {
			items[i] = NilBulk
		}
	}
	return Array(items)
}

func (s *Store) mset(args []string) string {
	if len(args)%2 != 0 {
		return Error("ERR wrong number of arguments for 'mset' command")
	}
	for i := 0; i < len(args); i += 2 {
		s.put(args[i], &entry{kind: kString, str: args[i+1]})
	}
	return Simple("OK")
}

func (s *Store) expire(key string, amount int64, valid bool, unit int64) string {
	if !valid {
		return NotInt
	}
	e := s.entry(key)
	if e == nil {
		return Integer(0)
	}
	if amount > (1<<62)/unit || amount < -(1<<62)/unit {
		return Error("ERR invalid expire time in 'expire' command")
	}
	e.hasExpiry, e.expiresAt = true, s.now()+amount*unit
	if e.expiresAt <= s.now() {
		s.remove(key)
	}
	return Integer(1)
}

func (s *Store) ttl(key string, seconds bool) string {
	e := s.entry(key)
	if e == nil {
		return Integer(-2)
	}
	if !e.hasExpiry {
		return Integer(-1)
	}
	ms := e.expiresAt - s.now()
	if seconds {
		return Integer((ms + 500) / 1000) // round half up
	}
	return Integer(ms)
}

func (s *Store) persist(args []string) string {
	e := s.entry(args[0])
	if e == nil || !e.hasExpiry {
		return Integer(0)
	}
	e.hasExpiry = false
	return Integer(1)
}

func (s *Store) typeCmd(args []string) string {
	if e := s.entry(args[0]); e != nil {
		return Simple(string(e.kind))
	}
	return Simple("none")
}

func globToRegexp(pattern string) (*regexp.Regexp, error) {
	var out strings.Builder
	out.WriteString("(?s)^")
	runes := []rune(pattern)
	for i := 0; i < len(runes); i++ {
		c := runes[i]
		switch c {
		case '*':
			out.WriteString(".*")
		case '?':
			out.WriteString(".")
		case '[':
			end := -1
			for j := i + 1; j < len(runes); j++ {
				if runes[j] == ']' {
					end = j
					break
				}
			}
			if end < 0 {
				out.WriteString(`\[`)
				continue
			}
			body := string(runes[i+1 : end])
			if body == "" {
				out.WriteString(`[^\x00-\x{10FFFF}]`) // matches nothing
			} else {
				body = strings.NewReplacer(`\`, `\\`, `[`, `\[`).Replace(body)
				if strings.HasPrefix(body, "^") {
					out.WriteString("[^" + body[1:] + "]")
				} else {
					out.WriteString("[" + body + "]")
				}
			}
			i = end
		default:
			out.WriteString(regexp.QuoteMeta(string(c)))
		}
	}
	out.WriteString("$")
	return regexp.Compile(out.String())
}

func (s *Store) keys(args []string) string {
	re, err := globToRegexp(args[0])
	if err != nil { // a malformed character class matches nothing
		return Array(nil)
	}
	var items []string
	for _, k := range s.liveKeys() {
		if re.MatchString(k) {
			items = append(items, Bulk(k))
		}
	}
	return Array(items)
}

func (s *Store) push(key string, values []string, left bool) string {
	e, wrong := s.typed(key, kList)
	if wrong {
		return WrongType
	}
	if e == nil {
		e = &entry{kind: kList}
		s.put(key, e)
	}
	for _, v := range values {
		if left {
			e.list = append([]string{v}, e.list...)
		} else {
			e.list = append(e.list, v)
		}
	}
	return Integer(int64(len(e.list)))
}

func (s *Store) pop(key string, left bool) string {
	e, wrong := s.typed(key, kList)
	if wrong {
		return WrongType
	}
	if e == nil {
		return NilBulk
	}
	var v string
	if left {
		v, e.list = e.list[0], e.list[1:]
	} else {
		v, e.list = e.list[len(e.list)-1], e.list[:len(e.list)-1]
	}
	s.cleanup(key, e)
	return Bulk(v)
}

func (s *Store) llen(args []string) string {
	e, wrong := s.typed(args[0], kList)
	if wrong {
		return WrongType
	}
	if e == nil {
		return Integer(0)
	}
	return Integer(int64(len(e.list)))
}

func (s *Store) lrange(args []string) string {
	e, wrong := s.typed(args[0], kList)
	if wrong {
		return WrongType
	}
	start, ok1 := parseInt(args[1])
	stop, ok2 := parseInt(args[2])
	if !ok1 || !ok2 {
		return NotInt
	}
	if e == nil {
		return Array(nil)
	}
	n := int64(len(e.list))
	if start < 0 {
		start = max(0, n+start)
	}
	if stop < 0 {
		stop += n
	}
	stop = min(stop, n-1)
	var items []string
	for i := start; i <= stop; i++ {
		items = append(items, Bulk(e.list[i]))
	}
	return Array(items)
}

func (s *Store) hset(args []string) string {
	key, pairs := args[0], args[1:]
	if len(pairs)%2 != 0 {
		return Error("ERR wrong number of arguments for 'hset' command")
	}
	e, wrong := s.typed(key, kHash)
	if wrong {
		return WrongType
	}
	if e == nil {
		e = &entry{kind: kHash, hash: &hash{values: map[string]string{}}}
		s.put(key, e)
	}
	var added int64
	for i := 0; i < len(pairs); i += 2 {
		if _, ok := e.hash.values[pairs[i]]; !ok {
			added++
			e.hash.order = append(e.hash.order, pairs[i])
		}
		e.hash.values[pairs[i]] = pairs[i+1]
	}
	return Integer(added)
}

func (s *Store) hget(args []string) string {
	e, wrong := s.typed(args[0], kHash)
	if wrong {
		return WrongType
	}
	if e == nil {
		return NilBulk
	}
	v, ok := e.hash.values[args[1]]
	return BulkOrNil(v, ok)
}

func (s *Store) hgetall(args []string) string {
	e, wrong := s.typed(args[0], kHash)
	if wrong {
		return WrongType
	}
	var items []string
	if e != nil {
		for _, f := range e.hash.order {
			items = append(items, Bulk(f), Bulk(e.hash.values[f]))
		}
	}
	return Array(items)
}

func (s *Store) hdel(args []string) string {
	e, wrong := s.typed(args[0], kHash)
	if wrong {
		return WrongType
	}
	if e == nil {
		return Integer(0)
	}
	var n int64
	for _, f := range args[1:] {
		if _, ok := e.hash.values[f]; !ok {
			continue
		}
		delete(e.hash.values, f)
		for i, o := range e.hash.order {
			if o == f {
				e.hash.order = append(e.hash.order[:i], e.hash.order[i+1:]...)
				break
			}
		}
		n++
	}
	s.cleanup(args[0], e)
	return Integer(n)
}

func (s *Store) hlen(args []string) string {
	e, wrong := s.typed(args[0], kHash)
	if wrong {
		return WrongType
	}
	if e == nil {
		return Integer(0)
	}
	return Integer(int64(len(e.hash.order)))
}

// ---------------------------------------------------------------- server

// Serve accepts connections on ln and serves them until ctx is cancelled or
// the listener fails. It closes ln and every open connection, waits for the
// connection goroutines, and returns. now is the clock in milliseconds (nil: wall clock).
func Serve(ctx context.Context, ln net.Listener, now func() int64) error {
	store := NewStore(now)
	var (
		mu    sync.Mutex
		conns = map[net.Conn]struct{}{}
		wg    sync.WaitGroup
	)
	stop := make(chan struct{})
	defer close(stop)
	go func() {
		select {
		case <-ctx.Done():
			ln.Close()
		case <-stop:
		}
	}()
	defer func() {
		ln.Close()
		mu.Lock()
		for c := range conns {
			c.Close()
		}
		mu.Unlock()
		wg.Wait()
	}()
	for {
		conn, err := ln.Accept()
		if err != nil {
			if ctx.Err() != nil || errors.Is(err, net.ErrClosed) {
				return nil
			}
			return err
		}
		mu.Lock()
		conns[conn] = struct{}{}
		mu.Unlock()
		wg.Add(1)
		go func() {
			defer wg.Done()
			defer func() {
				conn.Close()
				mu.Lock()
				delete(conns, conn)
				mu.Unlock()
			}()
			serveConn(conn, store)
		}()
	}
}

func serveConn(conn net.Conn, store *Store) {
	var parser RespParser
	buf := make([]byte, 64*1024)
	for {
		n, err := conn.Read(buf)
		if n > 0 {
			commands, perr := parser.Push(buf[:n])
			if perr != nil {
				_, _ = conn.Write([]byte(Error("ERR " + perr.Error())))
				return
			}
			var out strings.Builder
			for _, args := range commands {
				if strings.EqualFold(args[0], "QUIT") {
					out.WriteString(Simple("OK"))
					_, _ = conn.Write([]byte(out.String()))
					return
				}
				out.WriteString(store.Execute(args))
			}
			if out.Len() > 0 {
				if _, werr := conn.Write([]byte(out.String())); werr != nil {
					return
				}
			}
		}
		if err != nil {
			return
		}
	}
}
