package lesson

type Field struct {
	Name     string
	Env      string
	Type     string
	Default  any
	Required bool
}

type ConfigError struct {
	Problems map[string]string
}

func (e *ConfigError) Error() string { return "invalid configuration" }

func LoadConfig(env map[string]string, schema []Field) (map[string]any, error) {
	panic("TODO: LoadConfig")
}
