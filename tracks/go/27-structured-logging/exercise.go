package lesson

type Logger struct {
	// add fields
}

func Redact(v any) any { panic("TODO: Redact") }

func NewLogger(write func(string), now func() int64, level string, base map[string]any) (*Logger, error) {
	panic("TODO: NewLogger")
}

func (l *Logger) Log(level, msg string, fields map[string]any) error { panic("TODO: Log") }

func (l *Logger) Child(fields map[string]any) *Logger { panic("TODO: Child") }
