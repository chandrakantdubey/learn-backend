# Configuration from the environment

Services read configuration from environment variables (the twelve-factor approach). Parse and validate everything at startup, report **every** problem at once, and refuse to start on a bad config. A typo found at 3 a.m. on first use is worse than a crash at boot.

## Your task

`LoadConfig(env map[string]string, schema []Field) (map[string]any, error)` where

```go
type Field struct {
	Name     string // key in the result
	Env      string // environment variable
	Type     string // "string", "int", "bool", "port", "list"
	Default  any    // nil means no default
	Required bool
}
```

Types: `"string"`; `"int"` (optional leading `-`, digits only, returns `int`); `"bool"` (`true/false/1/0/yes/no`, any case); `"port"` (integer 1 to 65535, returns `int`); `"list"` (comma-separated, items trimmed, empty items dropped, returns `[]string`).

- A variable that is absent or an empty string is **missing**. A missing variable uses `Default` when it is non-nil. Otherwise, if `Required`, it is a problem `"missing"`. An optional field with no default is left out of the result.
- A present variable that does not parse is a problem `"invalid"`, even if a default exists.
- On any problem return `nil` and a `*ConfigError` whose `Problems` is `map[env var]"missing" | "invalid"` listing all of them.
- Defaults are used as given.

## Run

```bash
npm run go -- check 03.01
```

Background: [JavaScript version](../../../node/03-node/01-config-from-env/README.md), [delivery and migrations](../../../../guides/delivery-and-migrations.md).
