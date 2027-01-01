package lesson

// The correct implementation and seven mutants. Read it to understand the spec.
// Resist reading the mutants until your own Check stops finding them.

import "errors"

var (
	ErrUnknownCode   = errors.New("unknown code")
	ErrNegativeTotal = errors.New("total must not be negative")
)

type Result struct {
	TotalCents    int
	DiscountCents int
}

type Discounter interface {
	ApplyDiscount(totalCents int, code string) (Result, error)
}

type impl struct {
	rules         map[string]func(int) int
	skipRange     bool
	unknownIsNoop bool
}

func (d impl) ApplyDiscount(total int, code string) (Result, error) {
	if !d.skipRange && total < 0 {
		return Result{}, ErrNegativeTotal
	}
	rule, ok := d.rules[code]
	if !ok {
		if d.unknownIsNoop {
			return Result{total, 0}, nil
		}
		return Result{}, ErrUnknownCode
	}
	discount := rule(total)
	return Result{total - discount, discount}, nil
}

func rules(overrides map[string]func(int) int) map[string]func(int) int {
	base := map[string]func(int) int{
		"SAVE10": func(t int) int {
			if t >= 1000 {
				return t * 10 / 100
			}
			return 0
		},
		"FLAT5": func(t int) int { return min(t, 500) },
		"FREE":  func(t int) int { return t },
	}
	for k, v := range overrides {
		base[k] = v
	}
	return base
}

var Correct Discounter = impl{rules: rules(nil)}

var Mutants = map[string]Discounter{
	"SAVE10 min spend is exclusive (> instead of >=)": impl{rules: rules(map[string]func(int) int{"SAVE10": func(t int) int {
		if t > 1000 {
			return t * 10 / 100
		}
		return 0
	}})},
	"SAVE10 rounds instead of flooring": impl{rules: rules(map[string]func(int) int{"SAVE10": func(t int) int {
		if t >= 1000 {
			return (t*10 + 50) / 100
		}
		return 0
	}})},
	"SAVE10 ignores the minimum spend":    impl{rules: rules(map[string]func(int) int{"SAVE10": func(t int) int { return t * 10 / 100 }})},
	"FLAT5 can push the total below zero": impl{rules: rules(map[string]func(int) int{"FLAT5": func(int) int { return 500 }})},
	"FREE only gives 99% off":             impl{rules: rules(map[string]func(int) int{"FREE": func(t int) int { return t * 99 / 100 }})},
	"unknown codes are silently ignored":  impl{rules: rules(nil), unknownIsNoop: true},
	"negative totals are accepted":        impl{rules: rules(nil), skipRange: true},
}
