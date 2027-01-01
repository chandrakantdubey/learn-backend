# Migration runner

A schema migration is a numbered change script. Every environment applies the same scripts in the same order, exactly once. The runner decides **which** scripts to apply and refuses states that would corrupt history. It does not need a database to test: SQL execution and the bookkeeping table are passed in as functions. (Go's standard library has no SQL driver, so this lesson is written against `execute` and `record` callbacks, which is also how you would wrap `database/sql`.)

<!-- diagram:06-databases/08-migrations -->
*Figure: the runner validates everything before it touches the database, then applies pending migrations in version order and records each one. A failure stops the run and leaves later migrations pending.*

```mermaid
flowchart TD
    A["Migrations in code + versions recorded in the database"] --> B{"Duplicate versions,<br>unknown applied version,<br>or pending older than applied?"}
    B -- "yes" --> X["Refuse to run: nothing executed"]
    B -- "no" --> C["Next pending migration<br>in version order"]
    C --> D["execute(sql)"]
    D --> E{"Succeeded?"}
    E -- "no" --> F["Stop. Not recorded.<br>Later ones stay pending"]
    E -- "yes" --> G["record(version)"]
    G --> H{"More pending?"}
    H -- "yes" --> C
    H -- "no" --> I["Done: return versions applied"]
```
<!-- /diagram:06-databases/08-migrations -->

## Your task

```go
type Migration struct {
	Version int
	Name    string
	SQL     string
}
func Migrate(migrations []Migration, applied []int, execute func(sql string) error, record func(version int) error) ([]int, error)
```

- Process migrations in ascending version order. Skip applied ones. For each pending one call `execute(SQL)`, then `record(Version)`. Return the versions applied in this run (an empty non-nil slice when none).
- Return an error **before running anything** for: duplicate versions (`ErrDuplicateVersion`), an applied version missing from `migrations` (`ErrUnknownApplied`: the code is older than the database), or a pending migration whose version is lower than the highest applied one (`ErrOutOfOrder`).
- If `execute` or `record` fails, stop at once, return the versions applied so far and the error. Do not call `record` for a version whose `execute` failed, and do not run later ones.
- Do not modify the input slices.

## Run

```bash
npm run go -- check 06.08
```

Background: [JavaScript version](../../../node/06-databases/08-migrations/README.md), [delivery and migrations](../../../../guides/delivery-and-migrations.md).
