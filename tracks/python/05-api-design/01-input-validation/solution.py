def validate(schema, data):
    value = {}
    errors = {}
    for field, rule in schema.items():
        if field not in data or data[field] is None:
            if "default" in rule:
                value[field] = rule["default"]
            elif rule.get("required", False):
                errors[field] = "required"
            continue
        v = data[field]
        kind = rule.get("type")
        if kind == "string":
            if not isinstance(v, str):
                errors[field] = "type"
                continue
            v = v.strip()
            if "min_length" in rule and len(v) < rule["min_length"]:
                errors[field] = "min_length"
                continue
            if "max_length" in rule and len(v) > rule["max_length"]:
                errors[field] = "max_length"
                continue
        elif kind == "int":
            if isinstance(v, bool) or not isinstance(v, int):
                errors[field] = "type"
                continue
            if "min" in rule and v < rule["min"]:
                errors[field] = "min"
                continue
            if "max" in rule and v > rule["max"]:
                errors[field] = "max"
                continue
        elif kind == "bool":
            if not isinstance(v, bool):
                errors[field] = "type"
                continue
        value[field] = v
    if errors:
        return {"ok": False, "value": {}, "errors": errors}
    return {"ok": True, "value": value, "errors": {}}
