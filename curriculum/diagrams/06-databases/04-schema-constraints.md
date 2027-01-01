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
