package lesson

import "errors"

var ErrInvalidCursor = errors.New("invalid cursor")

type Item struct{ ID int }

type Page struct {
	Items      []Item
	NextCursor string
}

func EncodeCursor(id int) string { panic("TODO: EncodeCursor") }

func DecodeCursor(cursor string) (int, error) { panic("TODO: DecodeCursor") }

func Paginate(items []Item, limit int, cursor string) (Page, error) { panic("TODO: Paginate") }
