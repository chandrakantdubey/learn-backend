package lesson

type Param struct {
	Type     string
	Required bool
	Enum     []any
	Min, Max *float64
}

type Tool struct {
	Params  map[string]Param
	Handler func(args map[string]any) (any, error)
}

type ToolCall struct {
	Name      string
	Arguments any
}

type Message struct {
	Role, Content, Name string
	ToolCall            *ToolCall
	Result              any
	Error               map[string]string
}

type Reply struct {
	Type, Content, Name string
	Arguments           any
}

type Result struct {
	Status, Output, Reason string
	Messages               []Message
	Steps                  int
}

func ValidateToolCall(name string, arguments any, tools map[string]Tool) (map[string]any, map[string]string) {
	panic("TODO: ValidateToolCall")
}

func RunAgent(model func([]Message) Reply, tools map[string]Tool, input string, maxSteps int) Result {
	panic("TODO: RunAgent")
}
