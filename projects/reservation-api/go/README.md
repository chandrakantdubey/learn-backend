# Reservation API: Go

Specification: [../README.md](../README.md). Edit `starter/app.go` (package `reservationapi`).

```bash
npm run project -- reservation-api --lang go              # your starter
npm run project -- reservation-api --lang go --reference  # the reference solution
```

## No database in Go

The Go standard library has no SQLite driver and this course allows no third-party modules. The Go port therefore keeps its data **in memory** and uses a `sync.Mutex` to get the atomicity that the Node.js and Python ports get from database transactions. The HTTP contract and every behavior checked by the acceptance suite are the same.

What this changes:

- There is no schema and no migration. The "Enforce what you can with database constraints" advice in the specification becomes explicit checks inside the critical section: `available >= quantity` before decrementing, and a reservation can be cancelled only while it is `active`.
- Hold the mutex for the whole operation: idempotency lookup, stock check, decrement, insert reservation, remember key. Releasing it between check and decrement reintroduces the overselling bug (lesson 06.06).
- Data is lost when the process exits.

## API

```go
app := NewApp(tokens map[string]string)        // tokens: "tok_ann" -> "ann"
err := app.AddItem(Item{SKU: "lamp", Name: "Desk lamp", Quantity: 8})
handler := app.Handler()                       // http.Handler; the tests serve it with httptest.NewServer
```

| JavaScript | Go |
|---|---|
| `createApp({ db, tokens })` | `NewApp(tokens)`; there is no `db` |
| `app.addItem({ sku, name, quantity })` | `(*App).AddItem(Item{SKU, Name, Quantity}) error`; the error is non-nil for a duplicate SKU or a negative quantity |
| `app.server` | `(*App).Handler() http.Handler` |

`Item`, `MaxBody` (16 KiB) and the `App` type are in the starter.

## Notes

- Do not use `http.ServeMux` patterns for routing: the specification needs `404` for an unknown path, `405` with `Allow` for a wrong method, and JSON error bodies, and the checks run in a fixed order (route, method, authentication, content type, body, idempotency key, validation). A small table of method and `regexp` pairs does it.
- Limit the body with `http.MaxBytesReader`; test the error with `errors.As(err, new(*http.MaxBytesError))`.
- Decode the body with `json.Decoder` and `UseNumber`, so that `"quantity": "2"`, `1.5` and `true` are distinguished. A JSON number such as `2.0` counts as an integer, as in JavaScript. Reject trailing data after the JSON value.
- `url.Values` drops a parameter whose value has a bad percent escape (`after=%%%`). The suite expects `400 invalid_query` for it, so read the raw query.
- Return `"data": []`, not `null`, for an empty page: start from an empty slice. Use `*string` for `nextCursor` so that it encodes as `null`.
- The tests run handlers concurrently. `go test -race` must pass.
