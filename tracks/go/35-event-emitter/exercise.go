package lesson

type Emitter struct {
	// add fields
}

func (e *Emitter) On(event string, fn func(args ...any)) (off func()) { panic("TODO: On") }

func (e *Emitter) Once(event string, fn func(args ...any)) (off func()) { panic("TODO: Once") }

func (e *Emitter) Emit(event string, args ...any) bool { panic("TODO: Emit") }

func (e *Emitter) ListenerCount(event string) int { panic("TODO: ListenerCount") }
