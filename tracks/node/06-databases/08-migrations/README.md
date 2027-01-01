# Schema migrations

Code and schema change together, and production data is already there. A migration is a numbered, ordered, never-edited script that moves the schema from version N-1 to N. A tool records the current version so each migration runs exactly once on every environment.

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

## Concepts

- Never edit a migration that has been applied anywhere. Add a new one.
- Run each migration in a transaction so a failure leaves the previous version intact. (PostgreSQL supports transactional DDL; MySQL does not.)
- Track the version in the database itself. SQLite has `PRAGMA user_version`; most tools use a `schema_migrations` table.
- If the database version is **newer** than the code knows, refuse to start: an old deployment must not run against a schema it does not understand.
- Zero-downtime changes use *expand and contract*: add the new column (nullable), deploy code that writes both, backfill, switch reads, then drop the old column in a later migration. A single migration that renames a column breaks every instance still running the old code during the deploy.

## Your task

`migrate(db, migrations)` where `migrations` is `[{ version: 1, name: 'create users', up: 'CREATE TABLE ...' }, ...]`.

- Validate first: versions must be integers `1, 2, 3, ...` with no gaps or duplicates, in order. Otherwise throw `Error` with `code: 'INVALID_MIGRATIONS'` before touching the database.
- Read the current version with `PRAGMA user_version`. If it is greater than the latest migration, throw `code: 'DATABASE_NEWER'`.
- Apply each pending migration in order, each inside its own transaction that also sets `PRAGMA user_version = <version>` (PRAGMA `user_version` participates in the transaction in SQLite).
- If a migration fails, roll back that migration only, leave earlier ones applied, and throw `MigrationError` (provided) with `.version`, `.migrationName` and `.cause`.
- Return the array of versions applied (empty when up to date). Running twice applies nothing the second time.

## Run

```bash
npm run check -- 06.08
```

## Going deeper

[Data and transactions](../../../../guides/data-and-transactions.md).
