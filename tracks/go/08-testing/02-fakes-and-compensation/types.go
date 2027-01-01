package lesson

import (
	"context"
	"time"
)

type Item struct {
	SKU string
	Qty int
}

type Order struct {
	Items        []Item
	AmountCents  int
	PaymentToken string
	Email        string
}

type Receipt struct {
	OrderID string
	Status  string
	PaidAt  time.Time
}

type Inventory interface {
	Reserve(ctx context.Context, orderID string, items []Item) (string, error)
	Release(ctx context.Context, reservationID string) error
}

type Payments interface {
	Charge(ctx context.Context, amountCents int, token, idempotencyKey string) error
}

type Mailer interface {
	Send(ctx context.Context, to, orderID string) error
}

type Checkout struct {
	Payments  Payments
	Inventory Inventory
	Mailer    Mailer
	Now       func() time.Time
	IDs       func() string
	OnError   func(error)
}
