# Configuration from the environment

Services read configuration from environment variables (the twelve-factor approach). Parse and validate everything at startup, report **every** problem at once, and refuse to start on a bad config. A typo found at 3 a.m. on first use is worse than a crash at boot.

## Your task

`load_config(env, schema)` where `env` is a dict of strings (for example `os.environ`) and `schema` maps a config name to a rule:

```python
{"port": {"env": "PORT", "type": "port", "default": 8080},
 "db":   {"env": "DATABASE_URL", "type": "string", "required": True}}
```

Types: `"string"`, `"int"` (optional leading `-`, digits only), `"bool"` (`true/false/1/0/yes/no`, any case), `"port"` (integer 1 to 65535), `"list"` (comma-separated, items trimmed, empty items dropped).

- A variable that is missing or an empty string is **missing**. A missing variable uses `default` when the rule has one. Otherwise, if `required` is true, it is a problem `"missing"`. An optional field with no default is left out of the result.
- A present variable that does not parse is a problem `"invalid"`, even if a default exists.
- Return `{name: value}` with parsed values. When any problem exists raise `ConfigError` with `.problems` set to `{env_var_name: "missing" | "invalid"}` listing all of them.
- Defaults are used as given (not parsed).

## Run

```bash
npm run py -- check 03.01
```

Background: [JavaScript version](../../../node/03-node/01-config-from-env/README.md), [delivery and migrations](../../../../guides/delivery-and-migrations.md).
