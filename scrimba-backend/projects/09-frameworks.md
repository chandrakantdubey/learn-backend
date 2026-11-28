# Web applications — projects

[Project index](README.md) · [Related module](../modules/09-frameworks.md) · [Course overview](../README.md)

These are original course projects. Code fragments are starting/reference implementations; complete the milestones and verify each acceptance test in your lab.

## Project A — Authenticated library API with Express

**Lessons:** 234–314. Build a local library service: books, users, loans. GET /books supports search and bounded limit. POST /loans requires session + CSRF token; loan owner can list/return own loans. Reuse [session lab](../modules/09-frameworks.md#lesson-288), [SQLite lab](../modules/09-frameworks.md#lesson-265) and typed route patterns.

```sql
CREATE TABLE loans(
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  book_id INTEGER NOT NULL REFERENCES books(id),
  returned_at TEXT
);
CREATE UNIQUE INDEX one_active_loan ON loans(book_id) WHERE returned_at IS NULL;
```

Book rows and user rows must exist first. Use validated IDs, parameterized queries and unique partial index to resolve concurrent active loans; return 409 when unavailable. Write return update with WHERE id=? AND user_id=? AND returned_at IS NULL. **Acceptance:** anonymous create denied; invalid/unknown book denied; two callers cannot borrow same book; account cannot return another's loan; logout invalidates session. Local-only until proper session store, auth hardening and abuse controls are implemented. Stretch: due dates, pagination, migration and tests with real SQLite.

## Project B — NestJS issue tracker

**Lessons:** 315–335. Generate Nest app with IssuesModule, IssuesController, IssuesService; CRUD issue records {id,title,description,status}. Use runtime DTO validation and explicit allowed transitions open→in_progress→closed.

```ts
import {IsIn,IsString,Length} from 'class-validator';
export class CreateIssueDto {
  @IsString() @Length(1,100) title!:string;
  @IsString() @Length(1,2000) description!:string;
}
export class ChangeStatusDto {
  @IsIn(['open','in_progress','closed']) status!:'open'|'in_progress'|'closed';
}
```

Use global ValidationPipe with whitelist/forbidNonWhitelisted; guard writes using verified test authentication, then owner/assignee scope. Start with Map storage and replace via repository when ready. **Acceptance:** 201 create, 200 lookup/list, invalid DTO 400, absent ID 404, forbidden mutation denied, invalid state transition 409, 204 delete where permitted. Write unit tests for service and integration tests for pipes/guards. Stretch: PostgreSQL and optimistic version checking.

## Submission checklist

- [ ] Reproducible setup and run instructions
- [ ] Implementation covers the stated contract
- [ ] Happy-path and negative tests pass
- [ ] Known limitations and trade-offs documented
- [ ] Additional observations recorded in the relevant lesson's My notes
