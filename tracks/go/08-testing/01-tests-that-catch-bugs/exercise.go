package lesson

// Asserter is the part of testing.TB that Check needs.
type Asserter interface {
	Errorf(format string, args ...any)
}

// Check pins down impl.ApplyDiscount. Report each wrong result with a.Errorf.
//
// Example:
//
//	if got, err := impl.ApplyDiscount(2000, "SAVE10"); err != nil || got != (Result{1800, 200}) {
//		a.Errorf("SAVE10 on 2000: got %v, %v", got, err)
//	}
func Check(impl Discounter, a Asserter) {
}
