package multiplayergame

import "testing"

// guard is deferred at the top of every test. It turns a panic from the code
// under test (such as the starter's TODO panics) into a failure of that one
// test, so the rest of the suite still runs.
func guard(t *testing.T) {
	t.Helper()
	if r := recover(); r != nil {
		t.Fatalf("panic: %v", r)
	}
}
