// Package reservationapi: implement the contract in ../../README.md.
// The acceptance tests call NewApp, AddItem and Handler.
package reservationapi

import "net/http"

// MaxBody is the request body limit in bytes.
const MaxBody = 16 * 1024

// Item is administrative seed data.
type Item struct {
	SKU      string
	Name     string
	Quantity int
}

// App is the service. Add the fields you need.
type App struct{}

// NewApp creates an empty service. tokens maps bearer tokens to user ids.
// The store is in memory: guard it with a sync.Mutex so that checking and taking stock is atomic.
func NewApp(tokens map[string]string) *App { panic("TODO: NewApp") }

// AddItem seeds stock: total = available = Quantity. It returns an error on a duplicate SKU or a negative quantity.
func (a *App) AddItem(it Item) error { panic("TODO: AddItem") }

// Handler returns the HTTP handler for the whole contract.
func (a *App) Handler() http.Handler { panic("TODO: Handler") }
