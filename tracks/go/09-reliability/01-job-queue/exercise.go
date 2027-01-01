package lesson

import "errors"

var ErrNotReserved = errors.New("job is not reserved")

type Job struct {
	ID       int
	Payload  string
	Attempts int
}

type DeadJob struct {
	ID       int
	Payload  string
	Attempts int
	Error    string
}

type JobQueue struct {
	// add fields
}

func NewJobQueue(maxAttempts int, baseDelay, visibility float64, now func() float64) *JobQueue {
	panic("TODO: NewJobQueue")
}

func (q *JobQueue) Enqueue(payload string) int { panic("TODO: Enqueue") }

func (q *JobQueue) Reserve() (Job, bool) { panic("TODO: Reserve") }

func (q *JobQueue) Ack(id int) error { panic("TODO: Ack") }

func (q *JobQueue) Nack(id int, reason string) error { panic("TODO: Nack") }

func (q *JobQueue) Dead() []DeadJob { panic("TODO: Dead") }

func (q *JobQueue) Pending() int { panic("TODO: Pending") }
