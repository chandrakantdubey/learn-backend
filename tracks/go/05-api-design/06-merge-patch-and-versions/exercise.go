package lesson

import "errors"

var (
	ErrVersionConflict = errors.New("version conflict")
	ErrNotObject       = errors.New("patch must be an object")
)

type Resource struct {
	Version int
	Data    map[string]any
}

func MergePatch(target, patch any) any { panic("TODO: MergePatch") }

func ApplyPatch(res Resource, patch any, ifMatch int) (Resource, error) {
	panic("TODO: ApplyPatch")
}
