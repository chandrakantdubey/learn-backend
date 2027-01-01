package lesson

import (
	"fmt"
	"sort"
	"strings"
	"testing"
)

type recorder struct{ failures []string }

func (r *recorder) Errorf(format string, args ...any) {
	r.failures = append(r.failures, fmt.Sprintf(format, args...))
}

func TestCheckPassesAgainstTheCorrectImplementation(t *testing.T) {
	var r recorder
	Check(Correct, &r)
	if len(r.failures) != 0 {
		t.Fatalf("your checks fail on correct code:\n%s", strings.Join(r.failures, "\n"))
	}
}

func TestCheckCatchesEveryMutant(t *testing.T) {
	var survivors []string
	for name, m := range Mutants {
		var r recorder
		Check(m, &r)
		if len(r.failures) == 0 {
			survivors = append(survivors, name)
		}
	}
	sort.Strings(survivors)
	if len(survivors) > 0 {
		t.Fatalf("Surviving mutants (write a check that fails for each):\n  - %s", strings.Join(survivors, "\n  - "))
	}
}
