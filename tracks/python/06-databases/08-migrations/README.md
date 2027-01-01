# Migration runner

A schema migration is a numbered change script. Every environment applies the same scripts in the same order, exactly once. The runner decides **which** scripts to apply and refuses states that would corrupt history. It does not need a database to test: the SQL execution and the bookkeeping table are passed in.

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

`migrate(migrations, applied, execute, record)`:

- `migrations` is a list of `{"version": int, "name": str, "sql": str}` in any order. `applied` is an iterable of versions already recorded.
- `execute(sql)` runs one script. `record(version)` stores that the version is applied.
- Process migrations in ascending version order. Skip applied ones. For each pending one call `execute(sql)`, then `record(version)`. Return the list of versions applied in this run.
- Raise `ValueError` **before running anything** for: duplicate versions in `migrations`, a version in `applied` that is not in `migrations` (code is older than the database), or a pending migration whose version is lower than the highest applied version (it would be applied out of order).
- If `execute` raises, stop at once. Do not call `record` for that version, do not run later ones, and re-raise. Versions that already succeeded stay recorded.

## Run

```bash
npm run py -- check 06.08
```

Background: [JavaScript version](../../../node/06-databases/08-migrations/README.md), [delivery and migrations](../../../../guides/delivery-and-migrations.md).
