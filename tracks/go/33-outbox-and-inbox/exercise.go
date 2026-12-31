package lesson

type Event struct {
	ID      int
	Topic   string
	Payload any
}

type Tx struct{}

func (tx *Tx) Set(key string, value any) { panic("TODO: Set") }

func (tx *Tx) Emit(topic string, payload any) { panic("TODO: Emit") }

type Store struct {
	// add fields
}

func NewStore() *Store { panic("TODO: NewStore") }

func (s *Store) Transaction(fn func(tx *Tx) error) error { panic("TODO: Transaction") }

func (s *Store) Get(key string) (any, bool) { panic("TODO: Get") }

func (s *Store) Relay(publish func(Event) error) (int, error) { panic("TODO: Relay") }

func (s *Store) Pending() int { panic("TODO: Pending") }

type Inbox struct {
	// add fields
}

func NewInbox() *Inbox { panic("TODO: NewInbox") }

func (in *Inbox) Process(id string, handler func() error) (bool, error) { panic("TODO: Process") }
