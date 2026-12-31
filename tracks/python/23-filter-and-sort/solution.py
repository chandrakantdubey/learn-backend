def parse_list_query(params, rules):
    sort, filters, errors = [], {}, {}
    for name, raw in params.items():
        if name == "sort":
            seen = set()
            for part in raw.split(","):
                part = part.strip()
                if not part:
                    continue
                field, direction = (part[1:], "desc") if part.startswith("-") else (part, "asc")
                if field not in rules.get("sortable", []) or field in seen:
                    errors["sort"] = "invalid_sort_field"
                    continue
                seen.add(field)
                sort.append((field, direction))
        elif name in rules.get("filterable", {}):
            values = [v.strip() for v in raw.split(",") if v.strip()]
            if not values or any(v not in rules["filterable"][name] for v in values):
                errors[name] = "invalid_value"
            else:
                filters[name] = values
        else:
            errors[name] = "unknown_parameter"
    if errors:
        return {"ok": False, "sort": [], "filters": {}, "errors": errors}
    return {"ok": True, "sort": sort, "filters": filters, "errors": {}}
