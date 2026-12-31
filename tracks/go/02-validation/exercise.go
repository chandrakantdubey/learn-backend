package lesson

type Rule struct {
	Type      string
	Required  bool
	Default   any
	Min, Max  *int
	MinLength *int
	MaxLength *int
}

type Outcome struct {
	OK     bool
	Value  map[string]any
	Errors map[string]string
}

func Validate(schema map[string]Rule, data map[string]any) Outcome {
	panic("TODO: Validate")
}
