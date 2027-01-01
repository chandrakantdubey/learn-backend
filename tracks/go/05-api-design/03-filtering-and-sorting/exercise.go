package lesson

type Rules struct {
	Sortable   []string
	Filterable map[string][]string
}

type SortKey struct {
	Field string
	Desc  bool
}

type Query struct {
	OK      bool
	Sort    []SortKey
	Filters map[string][]string
	Errors  map[string]string
}

func ParseListQuery(params map[string]string, rules Rules) Query {
	panic("TODO: ParseListQuery")
}
