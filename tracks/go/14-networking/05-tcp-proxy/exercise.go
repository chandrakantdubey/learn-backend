package lesson

// Stats is a snapshot of the proxy counters.
type Stats struct {
	Active    int   // connections currently open
	Total     int   // connections that reached the target since start
	BytesUp   int64 // client -> target
	BytesDown int64 // target -> client
}

type Proxy struct {
	// add fields
}

// StartProxy listens on listenAddr (for example "127.0.0.1:0") and forwards
// every accepted connection to targetAddr.
func StartProxy(listenAddr, targetAddr string) (*Proxy, error) {
	panic("TODO: StartProxy")
}

// Addr returns the address the proxy listens on, with the real port.
func (p *Proxy) Addr() string {
	panic("TODO: Addr")
}

func (p *Proxy) Stats() Stats {
	panic("TODO: Stats")
}

// Close stops listening, closes every open connection and returns when all
// goroutines started by the proxy have exited. It is safe to call twice.
func (p *Proxy) Close() error {
	panic("TODO: Close")
}
