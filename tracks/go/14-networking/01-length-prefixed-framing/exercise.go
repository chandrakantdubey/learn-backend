package lesson

import (
	"errors"
	"time"
)

// DefaultMaxFrameSize is used whenever a max argument is zero or negative.
const DefaultMaxFrameSize = 1 << 20

var (
	ErrFrameTooLarge = errors.New("frame too large")
	ErrTruncated     = errors.New("stream ended inside a frame")
)

func EncodeFrame(payload []byte, max int) ([]byte, error) {
	panic("TODO: EncodeFrame")
}

type Decoder struct {
	// add fields
}

func NewDecoder(max int) *Decoder {
	panic("TODO: NewDecoder")
}

func (d *Decoder) Push(chunk []byte) ([][]byte, error) {
	panic("TODO: Push")
}

func (d *Decoder) Close() error {
	panic("TODO: Close")
}

func (d *Decoder) Pending() int {
	panic("TODO: Pending")
}

type EchoServer struct {
	// add fields
}

func StartEchoServer(addr string, max int) (*EchoServer, error) {
	panic("TODO: StartEchoServer")
}

func (s *EchoServer) Addr() string {
	panic("TODO: Addr")
}

func (s *EchoServer) Close() error {
	panic("TODO: Close")
}

func SendFrames(addr string, payloads [][]byte, max int, timeout time.Duration) ([][]byte, error) {
	panic("TODO: SendFrames")
}
