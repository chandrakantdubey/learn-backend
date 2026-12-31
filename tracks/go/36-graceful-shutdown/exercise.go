package lesson

import (
	"errors"
	"time"
)

var ErrNothingInFlight = errors.New("nothing in flight")

type Tracker struct {
	// add fields
}

func (t *Tracker) Start() bool { panic("TODO: Start") }

func (t *Tracker) Finish() error { panic("TODO: Finish") }

func (t *Tracker) InFlight() int { panic("TODO: InFlight") }

func (t *Tracker) Shutdown(timeout time.Duration) string { panic("TODO: Shutdown") }

func (t *Tracker) Draining() bool { panic("TODO: Draining") }
