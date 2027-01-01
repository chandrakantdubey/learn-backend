package lesson

import "errors"

var ErrLocked = errors.New("locked")

func ReadJSON(path string, dst any) (bool, error) { panic("TODO: ReadJSON") }

func WriteJSONAtomic(path string, v any) error { panic("TODO: WriteJSONAtomic") }

func WithFileLock(lockPath string, fn func() error) error { panic("TODO: WithFileLock") }
