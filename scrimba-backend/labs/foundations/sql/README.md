# SQL lab

Use a fresh local PostgreSQL database, never production. With PostgreSQL and psql installed:

```bash
createdb backend_course_lab
psql -v ON_ERROR_STOP=1 -d backend_course_lab -f schema.sql
psql -v ON_ERROR_STOP=1 -d backend_course_lab -f queries.sql
```

Expected category counts: stationery 2/70 units, home 2/14, empty 0/0; inventory value 43500 cents; above-average price Lamp; reservation temporarily reduces Notebook stock to 18, then rollback restores 20. Run queries repeatedly; schema only once on a fresh DB.

**Practice:** add a category with no product; write an outer join report; test conditional update for insufficient stock. Open two local psql clients and verify that concurrent conditional updates cannot drive stock negative. Add caller-scoped idempotency in a future project; the fixture's request_id is deliberately global. Use a disposable database name and confirm it before any cleanup.

See [database module](../../../modules/06-databases.md) and [database projects](../../../projects/06-databases.md).
