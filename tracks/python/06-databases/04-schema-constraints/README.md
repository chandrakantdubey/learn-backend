# Schema design and constraints

Application code has bugs and runs in many processes. A constraint in the database is enforced for every writer, every time. Design the schema so invalid states cannot be stored.

<!-- diagram:06-databases/04-schema-constraints -->
*Figure: the schema for this lesson. Deleting a user cascades to their posts, and deleting a post cascades to its tag links. `post_tags` is the join table of a many-to-many relation.*

```mermaid
erDiagram
    users ||--o{ posts : writes
    posts ||--o{ post_tags : has
    tags ||--o{ post_tags : labels
    users {
        int id PK
        text email UK "unique, case-insensitive"
        text name "not blank"
        text role "member or admin"
        text created_at
    }
    posts {
        int id PK
        int user_id FK "on delete cascade"
        text title "1 to 200 chars"
        text body
        text status "draft or published"
        text published_at "required when published"
    }
    tags {
        int id PK
        text name UK
    }
    post_tags {
        int post_id PK, FK
        int tag_id PK, FK
    }
```
<!-- /diagram:06-databases/04-schema-constraints -->

## Concepts

- `PRIMARY KEY` identifies a row. `UNIQUE` forbids duplicates (create it for natural keys like email).
- `NOT NULL` by default. Allow `NULL` only when "unknown/absent" is a legitimate state.
- `CHECK` enforces row-level rules: allowed enum values, positive quantities, and cross-column rules such as "a published post has a publish date".
- `FOREIGN KEY ... REFERENCES` prevents orphans. `ON DELETE CASCADE` deletes children with the parent; `RESTRICT` (the default) refuses to delete a parent that still has children. **SQLite only enforces foreign keys when you run `PRAGMA foreign_keys = ON` on each connection.** PostgreSQL always does.
- A many-to-many relation needs a join table whose composite primary key `(post_id, tag_id)` prevents duplicate links.
- `COLLATE NOCASE` makes uniqueness case-insensitive in SQLite (`Ann@x.com` equals `ann@x.com`). In PostgreSQL use `citext` or a unique index on `lower(email)`.

## Your task

`SCHEMA` in `exercise.py` is a SQL script (run with `conn.executescript`). Create:

```text
users(id, email, name, role, created_at)
  email   text, required, unique, case-insensitive
  name    text, required, must not be blank (whitespace only is blank)
  role    'member' (default) or 'admin'
  created_at  text, required, defaults to the current timestamp

posts(id, user_id, title, body, status, published_at)
  user_id  required, references users, deleting the user deletes their posts
  title    required, 1..200 characters
  body     required, defaults to ''
  status   'draft' (default) or 'published'
  published_at  nullable; required (not null) when status is 'published'

tags(id, name)             name required and unique
post_tags(post_id, tag_id) both reference their tables with cascade delete; each pair at most once
```

`id` columns are `INTEGER PRIMARY KEY`.

## Run

```bash
npm run py -- check 06.04
```

## Going deeper

[Data and transactions](../../../../guides/data-and-transactions.md).
