# Reservation API: Python

Specification: [../README.md](../README.md). Edit `starter/reservation_api.py`.

```bash
npm run project -- reservation-api --lang python              # your starter
npm run project -- reservation-api --lang python --reference  # the reference solution
```

## API

```python
app = create_app(db, tokens)   # db: sqlite3.Connection, tokens: {"tok_ann": "ann", ...}
app.add_item(sku, name, quantity)
server = app.make_server("127.0.0.1", 0)   # bound http.server.ThreadingHTTPServer, not yet serving
```

| JavaScript | Python |
|---|---|
| `createApp({ db, tokens })` | `create_app(db, tokens)` |
| `db` is a `DatabaseSync` | `db` is a `sqlite3.Connection` opened with `check_same_thread=False`, because request threads share it |
| `app.addItem({ sku, name, quantity })` | `app.add_item(sku, name, quantity)`. Raises `sqlite3.IntegrityError` for a duplicate sku or a negative quantity |
| `app.server`, an unbound `http.Server` | `app.make_server(host, port)`, a `ThreadingHTTPServer` that is already bound. The tests run `serve_forever` in a thread, read `server.server_address[1]`, and call `shutdown()` and `server_close()` in cleanup |

The HTTP contract, status codes, error codes and headers are exactly those of the specification. JSON keys keep the specification's spelling (`nextCursor`).

## Notes

- `create_app` owns the schema. Set `db.isolation_level = None` so that `sqlite3` does not open implicit transactions, then issue `BEGIN IMMEDIATE`, `COMMIT` and `ROLLBACK` yourself. Run `PRAGMA foreign_keys = ON`: unlike `node:sqlite`, `sqlite3` leaves foreign keys off by default.
- `Connection.executescript` commits implicitly, so run migration statements one at a time (`sqlite3.complete_statement` helps split a script) inside one transaction, and store the version in `PRAGMA user_version`.
- One connection is shared by all request threads, which is not safe by itself. Guard every use of it with one `threading.RLock`, and hold it across the whole check-and-decrement transaction. `BEGIN IMMEDIATE` then protects you from other processes as well.
- `http.server` does not read the body for you. Read exactly `Content-Length` bytes. If the declared length is above 16 KiB, drain it (up to a limit), answer `413`, and close the connection. Always consume or drain a body you did not read, or the next request on a keep-alive connection is corrupted.
- Set `protocol_version = "HTTP/1.1"` and always send `Content-Length`. Assign one handler method to all of `do_GET`, `do_POST`, `do_PUT`, `do_PATCH`, `do_DELETE`, `do_HEAD` and `do_OPTIONS`, or `http.server` answers unknown methods with an HTML 501 instead of the JSON `405`.
- Set `request_queue_size` above the default 5 on the server class: the tests open 25 connections at once.
- `bool` is a subclass of `int` in Python: `{"quantity": true}` must be rejected. A JSON number such as `2.0` is an integer in JavaScript and is accepted there; the reference accepts it too.
- A cursor for `/v1/items` encodes a string, a cursor for `/v1/reservations` an integer. The reference rejects a cursor of the wrong type with `400 invalid_query`.
