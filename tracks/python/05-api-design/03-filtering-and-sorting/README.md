# Safe filtering and sorting

List endpoints accept `?sort=-created,name&status=open,closed`. Never pass client strings into SQL or attribute lookups. Parse them against an **allowlist** and report every invalid parameter.

## Your task

`parse_list_query(params, rules)` where `params` is a dict of strings and `rules` is:

```python
{"sortable": ["created", "name"],
 "filterable": {"status": ["open", "closed"], "priority": ["low", "high"]}}
```

Return `{"ok": bool, "sort": [...], "filters": {...}, "errors": {...}}`:

- `sort` is a comma-separated list of fields. A leading `-` means descending. Result: `[("created", "desc"), ("name", "asc")]`. A field not in `sortable` gives `errors["sort"] = "invalid_sort_field"`. A repeated field also gives that error. Blank entries are ignored. No `sort` parameter gives `[]`.
- Each filterable field takes a comma-separated list of allowed values: `filters["status"] = ["open", "closed"]`. A value not in the allowed list gives `errors[field] = "invalid_value"`. An empty value gives `"invalid_value"` too.
- Any other parameter name gives `errors[name] = "unknown_parameter"`.
- `ok` is `True` only when there are no errors. When not ok, `sort` and `filters` are empty.

## Run

```bash
npm run py -- check 05.03
```

Background: [JavaScript version](../../../node/05-api-design/03-filtering-and-sorting/README.md), [SQL injection and repositories](../../../../guides/data-and-transactions.md).
