import re


class ConfigError(Exception):
    def __init__(self, problems):
        super().__init__(f"invalid configuration: {problems}")
        self.problems = problems


_BOOLS = {"true": True, "1": True, "yes": True, "false": False, "0": False, "no": False}


def _parse(kind, raw):
    if kind == "string":
        return raw
    if kind == "int":
        if not re.fullmatch(r"-?\d+", raw):
            raise ValueError(raw)
        return int(raw)
    if kind == "port":
        if not re.fullmatch(r"\d+", raw) or not 1 <= int(raw) <= 65535:
            raise ValueError(raw)
        return int(raw)
    if kind == "bool":
        return _BOOLS[raw.lower()]
    if kind == "list":
        return [item.strip() for item in raw.split(",") if item.strip()]
    raise ValueError(kind)


def load_config(env, schema):
    config, problems = {}, {}
    for name, rule in schema.items():
        var = rule["env"]
        raw = env.get(var)
        if raw is None or raw == "":
            if "default" in rule:
                config[name] = rule["default"]
            elif rule.get("required", False):
                problems[var] = "missing"
            continue
        try:
            config[name] = _parse(rule.get("type", "string"), raw)
        except (ValueError, KeyError):
            problems[var] = "invalid"
    if problems:
        raise ConfigError(problems)
    return config
