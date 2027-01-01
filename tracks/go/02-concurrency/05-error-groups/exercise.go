package lesson

import "context"

type Group struct {
	// add fields
}

func WithContext(ctx context.Context) (*Group, context.Context) { panic("TODO: WithContext") }

func (g *Group) SetLimit(n int) { panic("TODO: SetLimit") }

func (g *Group) Go(fn func() error) { panic("TODO: Go") }

func (g *Group) Wait() error { panic("TODO: Wait") }
