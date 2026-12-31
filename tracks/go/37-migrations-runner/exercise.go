package lesson

import "errors"

var (
	ErrDuplicateVersion = errors.New("duplicate migration version")
	ErrUnknownApplied   = errors.New("database has a version unknown to this code")
	ErrOutOfOrder       = errors.New("pending migration is older than an applied one")
)

type Migration struct {
	Version int
	Name    string
	SQL     string
}

func Migrate(migrations []Migration, applied []int, execute func(sql string) error, record func(version int) error) ([]int, error) {
	panic("TODO: Migrate")
}
