package lesson

// FramingError reports a message framing violation. Code is one of the
// strings listed in the README.
type FramingError struct {
	Code    string
	Message string
}

func (e *FramingError) Error() string {
	if e.Message != "" {
		return e.Code + ": " + e.Message
	}
	return e.Code
}

// Options limits what a decoder accepts. A zero field selects the default.
type Options struct {
	MaxBodySize     int // default 1048576
	MaxLineLength   int // default 1024
	MaxTrailerBytes int // default 8192
}

type BodyDecoder struct {
	// add the state you need
}

func NewBodyDecoder(headers [][2]string, opts Options) (*BodyDecoder, error) {
	panic("TODO: NewBodyDecoder")
}

func (d *BodyDecoder) Write(p []byte) (data []byte, done bool, rest []byte, err error) {
	panic("TODO: Write")
}

func (d *BodyDecoder) Done() bool {
	panic("TODO: Done")
}

func (d *BodyDecoder) Trailers() [][2]string {
	panic("TODO: Trailers")
}

func (d *BodyDecoder) End() error {
	panic("TODO: End")
}
