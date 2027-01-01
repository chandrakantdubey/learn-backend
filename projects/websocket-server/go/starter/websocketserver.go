// Package websocketserver implements RFC 6455 from raw bytes: the upgrade handshake, frame
// encoding and decoding, fragmentation, ping/pong, the close handshake, and a chat server.
//
// Starter: replace every panic("TODO: ...") with a real implementation.
package websocketserver

import (
	"bufio"
	"net"
	"net/http"
	"sync"
	"time"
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

// Frame is one decoded frame. Payload is already unmasked.
type Frame struct {
	Fin     bool
	Opcode  byte
	Payload []byte
}

// AcceptKey returns the Sec-WebSocket-Accept value for a client key.
func AcceptKey(key string) string {
	panic("TODO: AcceptKey")
}

// EncodeFrame serializes a frame with the shortest length encoding. It masks the payload
// only when maskKey has 4 bytes.
func EncodeFrame(f Frame, maskKey []byte) []byte {
	panic("TODO: EncodeFrame")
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

// Push adds bytes and returns every complete frame. On a violation it returns a *ProtocolError.
func (p *FrameParser) Push(chunk []byte) ([]Frame, error) {
	panic("TODO: FrameParser.Push")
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

	mu sync.Mutex
	// TODO: add the state you need (closed flags, parser, fragment buffer, close timer).
}

// SendText sends a text message.
func (c *Conn) SendText(s string) { panic("TODO: Conn.SendText") }

// SendBinary sends a binary message.
func (c *Conn) SendBinary(b []byte) { panic("TODO: Conn.SendBinary") }

// Ping sends a ping frame.
func (c *Conn) Ping(payload []byte) { panic("TODO: Conn.Ping") }

// Close sends a close frame and waits up to CloseTimeout for the peer's close frame.
func (c *Conn) Close(code int, reason string) { panic("TODO: Conn.Close") }

// Options configures NewWebSocketServer.
type Options struct {
	// MaxPayload is the largest frame and message accepted. Zero means DefaultMaxPayload.
	MaxPayload int
	// OnConnection is called after the 101 response was written.
	OnConnection func(conn *Conn, req *http.Request)
}

// NewWebSocketServer returns an http.Handler that upgrades WebSocket requests.
//
// Hijack the connection, write the 101 response yourself, and read frames from the
// bufio.Reader that Hijack returns (it may already hold bytes that followed the headers).
func NewWebSocketServer(opts Options) http.Handler {
	panic("TODO: NewWebSocketServer")
}

// NewChatServer returns an http.Handler with the chat protocol from the specification.
func NewChatServer() http.Handler {
	panic("TODO: NewChatServer")
}
