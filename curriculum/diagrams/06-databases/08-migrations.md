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
