# Safe filtering and sorting

List endpoints accept `?sort=-created,name&status=open,closed`. Never pass client strings into SQL or field lookups. Parse them against an **allowlist** and report every invalid parameter.

## Your task

```go
type Rules struct {
	Sortable   []string
	Filterable map[string][]string // field -> allowed values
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
func ParseListQuery(params map[string]string, rules Rules) Query
```

- `sort` is a comma-separated list of fields. A leading `-` means descending. A field not in `Sortable`, or a repeated field, gives `Errors["sort"] = "invalid_sort_field"`. Blank entries are ignored.
- Each filterable field takes a comma-separated list of allowed values: `Filters["status"] = ["open", "closed"]`. A value not in the allowed list, or an empty value, gives `Errors[field] = "invalid_value"`.
- Any other parameter gives `Errors[name] = "unknown_parameter"`.
- `OK` is true only when there are no errors. Always return non-nil `Filters` and `Errors` maps. When not OK, `Sort` is empty and `Filters` is empty.

## Run

```bash
npm run go -- check 05.03
```

Background: [JavaScript version](../../../node/05-api-design/03-filtering-and-sorting/README.md), [SQL injection and repositories](../../../../guides/data-and-transactions.md).
