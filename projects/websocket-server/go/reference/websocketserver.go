// Package websocketserver implements RFC 6455 from raw bytes: the upgrade handshake, frame
// encoding and decoding, fragmentation, ping/pong, the close handshake, and a chat server.
package websocketserver

import (
	"bufio"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// GUID is the fixed string appended to the client key to compute Sec-WebSocket-Accept.
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"

// DefaultMaxPayload is the largest accepted frame and message (1 MiB).
const DefaultMaxPayload = 1024 * 1024

// CloseTimeout is how long Conn.Close waits for the peer's close frame.
const CloseTimeout = 2 * time.Second

// Opcodes.
const (
	OpContinuation = 0x0
	OpText         = 0x1
	OpBinary       = 0x2
	OpClose        = 0x8
	OpPing         = 0x9
	OpPong         = 0xA
)

// ProtocolError is a violation of the WebSocket protocol. Code is the close status to send.
type ProtocolError struct {
	Code    int
	Message string
}

func (e *ProtocolError) Error() string { return e.Message }

func protocolError(message string, code int) *ProtocolError {
	return &ProtocolError{Code: code, Message: message}
}

// Frame is one decoded frame. Payload is already unmasked.
type Frame struct {
	Fin     bool
	Opcode  byte
	Payload []byte
}

// AcceptKey returns the Sec-WebSocket-Accept value for a client key.
func AcceptKey(key string) string {
	sum := sha1.Sum([]byte(key + GUID))
	return base64.StdEncoding.EncodeToString(sum[:])
}

// EncodeFrame serializes a frame with the shortest length encoding. It masks the payload
// only when maskKey has 4 bytes.
func EncodeFrame(f Frame, maskKey []byte) []byte {
	n := len(f.Payload)
	masked := len(maskKey) == 4
	var maskBit byte
	if masked {
		maskBit = 0x80
	}
	first := f.Opcode
	if f.Fin {
		first |= 0x80
	}
	out := make([]byte, 0, 14+n)
	switch {
	case n < 126:
		out = append(out, first, maskBit|byte(n))
	case n <= 0xFFFF:
		out = append(out, first, maskBit|126, byte(n>>8), byte(n))
	default:
		out = append(out, first, maskBit|127)
		out = binary.BigEndian.AppendUint64(out, uint64(n))
	}
	if !masked {
		return append(out, f.Payload...)
	}
	out = append(out, maskKey...)
	for i, b := range f.Payload {
		out = append(out, b^maskKey[i%4])
	}
	return out
}

// FrameParser turns a byte stream into frames. It is not safe for concurrent use.
type FrameParser struct {
	buf         []byte
	requireMask bool
	maxPayload  int
}

// NewFrameParser returns a parser. Use requireMask=true for the server side.
func NewFrameParser(requireMask bool, maxPayload int) *FrameParser {
	return &FrameParser{requireMask: requireMask, maxPayload: maxPayload}
}

func validOpcode(op byte) bool {
	switch op {
	case OpContinuation, OpText, OpBinary, OpClose, OpPing, OpPong:
		return true
	}
	return false
}

// Push adds bytes and returns every complete frame. On a violation it returns a *ProtocolError.
func (p *FrameParser) Push(chunk []byte) ([]Frame, error) {
	p.buf = append(p.buf, chunk...)
	var frames []Frame
	for {
		b := p.buf
		if len(b) < 2 {
			break
		}
		if b[0]&0x70 != 0 {
			return nil, protocolError("RSV bits must be 0", 1002)
		}
		fin := b[0]&0x80 != 0
		opcode := b[0] & 0x0F
		if !validOpcode(opcode) {
			return nil, protocolError(fmt.Sprintf("unknown opcode %d", opcode), 1002)
		}
		masked := b[1]&0x80 != 0
		if p.requireMask && !masked {
			return nil, protocolError("client frames must be masked", 1002)
		}
		length := uint64(b[1] & 0x7F)
		offset := 2
		if length == 126 {
			if len(b) < 4 {
				break
			}
			length = uint64(binary.BigEndian.Uint16(b[2:]))
			offset = 4
		} else if length == 127 {
			if len(b) < 10 {
				break
			}
			length = binary.BigEndian.Uint64(b[2:])
			if length>>63 != 0 {
				return nil, protocolError("64-bit length has top bit set", 1002)
			}
			offset = 10
		}
		if opcode >= 0x8 && (!fin || length > 125) {
			return nil, protocolError("invalid control frame", 1002)
		}
		if length > uint64(p.maxPayload) {
			return nil, protocolError("message too big", 1009)
		}
		start := offset
		if masked {
			start += 4
		}
		total := start + int(length)
		if len(b) < total {
			break
		}
		payload := make([]byte, int(length))
		copy(payload, b[start:total])
		if masked {
			key := b[offset : offset+4]
			for i := range payload {
				payload[i] ^= key[i%4]
			}
		}
		frames = append(frames, Frame{Fin: fin, Opcode: opcode, Payload: payload})
		p.buf = b[total:]
	}
	if len(p.buf) == 0 {
		p.buf = nil
	}
	return frames, nil
}

// Conn is one upgraded WebSocket connection. Assign OnMessage and OnClose inside
// Options.OnConnection, before it returns. Both callbacks run on the connection's read goroutine.
type Conn struct {
	// OnMessage receives a complete message. Text messages are valid UTF-8.
	OnMessage func(data []byte, isBinary bool)
	// OnClose is called exactly once with the close code, or 1006 if the socket died.
	OnClose func(code int, reason string)

	nc         net.Conn
	br         *bufio.Reader
	maxPayload int
	parser     *FrameParser

	mu        sync.Mutex
	closed    bool
	closeSent bool
	timer     *time.Timer

	fragments      [][]byte
	fragmentOpcode byte
	fragmentBytes  int
}

func newConn(nc net.Conn, br *bufio.Reader, maxPayload int) *Conn {
	return &Conn{
		OnMessage:  func([]byte, bool) {},
		OnClose:    func(int, string) {},
		nc:         nc,
		br:         br,
		maxPayload: maxPayload,
		parser:     NewFrameParser(true, maxPayload),
	}
}

// SendText sends a text message.
func (c *Conn) SendText(s string) {
	c.write(EncodeFrame(Frame{Fin: true, Opcode: OpText, Payload: []byte(s)}, nil))
}

// SendBinary sends a binary message.
func (c *Conn) SendBinary(b []byte) {
	c.write(EncodeFrame(Frame{Fin: true, Opcode: OpBinary, Payload: b}, nil))
}

// Ping sends a ping frame.
func (c *Conn) Ping(payload []byte) {
	c.write(EncodeFrame(Frame{Fin: true, Opcode: OpPing, Payload: payload}, nil))
}

// Close sends a close frame and waits up to CloseTimeout for the peer's close frame.
func (c *Conn) Close(code int, reason string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.closeSent || c.closed {
		return
	}
	c.closeSent = true
	payload := binary.BigEndian.AppendUint16(nil, uint16(code))
	payload = append(payload, reason...)
	c.writeLocked(EncodeFrame(Frame{Fin: true, Opcode: OpClose, Payload: payload}, nil))
	c.timer = time.AfterFunc(CloseTimeout, func() { c.nc.Close() })
}

func (c *Conn) write(data []byte) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.writeLocked(data)
}

func (c *Conn) writeLocked(data []byte) {
	if c.closed {
		return
	}
	_ = c.nc.SetWriteDeadline(time.Now().Add(10 * time.Second))
	_, _ = c.nc.Write(data)
}

func (c *Conn) finish(code int, reason string) {
	c.mu.Lock()
	if c.closed {
		c.mu.Unlock()
		return
	}
	c.closed = true
	if c.timer != nil {
		c.timer.Stop()
	}
	c.mu.Unlock()
	c.OnClose(code, reason)
}

func (c *Conn) isClosed() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.closed
}

// run reads until the connection is over.
func (c *Conn) run() {
	defer c.linger()
	buf := make([]byte, 64*1024)
	for !c.isClosed() {
		n, err := c.br.Read(buf)
		if n > 0 {
			c.onData(buf[:n])
		}
		if err != nil {
			c.finish(1006, "")
			return
		}
	}
}

// linger sends FIN after our close frame and lets the peer read it before the socket is
// closed. Closing with unread input would reset the connection and could lose the frame.
func (c *Conn) linger() {
	if tc, ok := c.nc.(*net.TCPConn); ok {
		_ = tc.CloseWrite()
	}
	_ = c.nc.SetReadDeadline(time.Now().Add(500 * time.Millisecond))
	_, _ = io.Copy(io.Discard, c.nc)
	_ = c.nc.Close()
}

func (c *Conn) onData(chunk []byte) {
	frames, err := c.parser.Push(chunk)
	if err != nil {
		pe := err.(*ProtocolError)
		c.fail(pe.Code, pe.Message)
		return
	}
	for _, f := range frames {
		if c.isClosed() {
			return
		}
		c.onFrame(f)
	}
}

func (c *Conn) fail(code int, reason string) {
	c.Close(code, reason)
	c.finish(code, reason)
}

func (c *Conn) onFrame(f Frame) {
	switch f.Opcode {
	case OpClose:
		code := 1005
		if len(f.Payload) >= 2 {
			code = int(binary.BigEndian.Uint16(f.Payload))
		}
		reason := ""
		if len(f.Payload) > 2 {
			reason = strings.ToValidUTF8(string(f.Payload[2:]), "\uFFFD")
		}
		c.mu.Lock()
		echo := !c.closeSent
		c.closeSent = true
		c.mu.Unlock()
		if echo {
			head := f.Payload
			if len(head) > 2 {
				head = head[:2]
			}
			c.write(EncodeFrame(Frame{Fin: true, Opcode: OpClose, Payload: head}, nil))
		}
		c.finish(code, reason)
		return
	case OpPing:
		c.write(EncodeFrame(Frame{Fin: true, Opcode: OpPong, Payload: f.Payload}, nil))
		return
	case OpPong:
		return
	case OpContinuation:
		if c.fragmentOpcode == 0 {
			c.fail(1002, "unexpected continuation")
			return
		}
	default:
		if c.fragmentOpcode != 0 {
			c.fail(1002, "expected continuation")
			return
		}
		c.fragmentOpcode = f.Opcode
	}
	c.fragmentBytes += len(f.Payload)
	if c.fragmentBytes > c.maxPayload {
		c.fail(1009, "message too big")
		return
	}
	c.fragments = append(c.fragments, f.Payload)
	if !f.Fin {
		return
	}
	var data []byte
	for _, part := range c.fragments {
		data = append(data, part...)
	}
	kind := c.fragmentOpcode
	c.fragments, c.fragmentOpcode, c.fragmentBytes = nil, 0, 0
	if kind == OpBinary {
		c.OnMessage(data, true)
		return
	}
	if !utf8.Valid(data) {
		c.fail(1007, "invalid UTF-8")
		return
	}
	c.OnMessage(data, false)
}

// Options configures NewWebSocketServer.
type Options struct {
	// MaxPayload is the largest frame and message accepted. Zero means DefaultMaxPayload.
	MaxPayload int
	// OnConnection is called after the 101 response was written.
	OnConnection func(conn *Conn, req *http.Request)
}

var keyPattern = regexp.MustCompile(`^[A-Za-z0-9+/]{22}==$`)
var upgradeToken = regexp.MustCompile(`(?i)(^|,\s*)upgrade(\s*,|$)`)

func reject(w http.ResponseWriter, status int, headers map[string]string) {
	for k, v := range headers {
		w.Header().Set(k, v)
	}
	w.Header().Set("Connection", "close")
	w.WriteHeader(status)
}

// NewWebSocketServer returns an http.Handler that upgrades WebSocket requests.
func NewWebSocketServer(opts Options) http.Handler {
	maxPayload := opts.MaxPayload
	if maxPayload == 0 {
		maxPayload = DefaultMaxPayload
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		key := strings.Join(r.Header.Values("Sec-WebSocket-Key"), ", ")
		connection := strings.Join(r.Header.Values("Connection"), ", ")
		if r.Method != http.MethodGet || strings.ToLower(strings.TrimSpace(r.Header.Get("Upgrade"))) != "websocket" || !upgradeToken.MatchString(connection) {
			reject(w, http.StatusBadRequest, nil)
			return
		}
		if r.Header.Get("Sec-WebSocket-Version") != "13" {
			reject(w, http.StatusUpgradeRequired, map[string]string{"Sec-WebSocket-Version": "13"})
			return
		}
		if raw, err := base64.StdEncoding.DecodeString(key); !keyPattern.MatchString(key) || err != nil || len(raw) != 16 {
			reject(w, http.StatusBadRequest, nil)
			return
		}
		hj, ok := w.(http.Hijacker)
		if !ok {
			reject(w, http.StatusInternalServerError, nil)
			return
		}
		nc, brw, err := hj.Hijack()
		if err != nil {
			return
		}
		_ = nc.SetDeadline(time.Time{})
		resp := "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + AcceptKey(key) + "\r\n\r\n"
		if _, err := nc.Write([]byte(resp)); err != nil {
			nc.Close()
			return
		}
		// brw.Reader may already hold bytes that followed the request headers.
		conn := newConn(nc, brw.Reader, maxPayload)
		if opts.OnConnection != nil {
			opts.OnConnection(conn, r)
		}
		conn.run()
	})
}

type member struct {
	name string
	conn *Conn
}

// NewChatServer returns an http.Handler with the chat protocol from the specification.
func NewChatServer() http.Handler {
	var mu sync.Mutex
	rooms := map[string][]member{}

	send := func(c *Conn, v map[string]any) {
		data, _ := json.Marshal(v)
		c.SendText(string(data))
	}

	return NewWebSocketServer(Options{OnConnection: func(conn *Conn, _ *http.Request) {
		var room, name string
		joined := false

		conn.OnMessage = func(data []byte, isBinary bool) {
			var msg map[string]any
			var decoded any
			if isBinary || json.Unmarshal(data, &decoded) != nil {
				send(conn, map[string]any{"type": "error", "message": "invalid JSON"})
				return
			}
			msg, _ = decoded.(map[string]any)
			kind, _ := msg["type"].(string)
			mu.Lock()
			defer mu.Unlock()
			switch kind {
			case "join":
				if joined {
					send(conn, map[string]any{"type": "error", "message": "already joined"})
					return
				}
				r, _ := msg["room"].(string)
				n, _ := msg["name"].(string)
				if r == "" || n == "" {
					send(conn, map[string]any{"type": "error", "message": "room and name are required"})
					return
				}
				for _, m := range rooms[r] {
					if m.name == n {
						send(conn, map[string]any{"type": "error", "message": "name taken"})
						return
					}
				}
				for _, m := range rooms[r] {
					send(m.conn, map[string]any{"type": "joined-notice", "name": n})
				}
				rooms[r] = append(rooms[r], member{n, conn})
				room, name, joined = r, n, true
				names := make([]string, 0, len(rooms[r]))
				for _, m := range rooms[r] {
					names = append(names, m.name)
				}
				send(conn, map[string]any{"type": "joined", "room": r, "members": names})
			case "say":
				if !joined {
					send(conn, map[string]any{"type": "error", "message": "join a room first"})
					return
				}
				text, _ := msg["text"].(string)
				if n := utf8.RuneCountInString(text); n == 0 || n > 500 {
					send(conn, map[string]any{"type": "error", "message": "text must be 1-500 characters"})
					return
				}
				for _, m := range rooms[room] {
					send(m.conn, map[string]any{"type": "message", "room": room, "from": name, "text": text})
				}
			default:
				send(conn, map[string]any{"type": "error", "message": "unknown message type"})
			}
		}

		conn.OnClose = func(code int, reason string) {
			mu.Lock()
			defer mu.Unlock()
			if !joined {
				return
			}
			joined = false
			members := rooms[room][:0:0]
			for _, m := range rooms[room] {
				if m.conn != conn {
					members = append(members, m)
				}
			}
			if len(members) == 0 {
				delete(rooms, room)
			} else {
				rooms[room] = members
			}
			for _, m := range members {
				send(m.conn, map[string]any{"type": "left", "name": name})
			}
		}
	}})
}
