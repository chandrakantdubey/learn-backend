"""The correct implementation and eight mutants. Read it to understand the spec.
Resist reading the mutants until your own check stops finding them."""

RULES = {
    "SAVE10": lambda total: (total * 10) // 100 if total >= 1000 else 0,
    "FLAT5": lambda total: min(total, 500),
    "FREE": lambda total: total,
}


class Impl:
    def __init__(self, rules=None, skip_type_check=False, skip_range_check=False, unknown_is_noop=False):
        self.rules = {**RULES, **(rules or {})}
        self.skip_type_check = skip_type_check
        self.skip_range_check = skip_range_check
        self.unknown_is_noop = unknown_is_noop

    def apply_discount(self, total_cents, code):
        if not self.skip_type_check and (isinstance(total_cents, bool) or not isinstance(total_cents, int)):
            raise TypeError("total_cents must be an int")
        if not self.skip_range_check and total_cents < 0:
            raise ValueError("total_cents must not be negative")
        rule = self.rules.get(code)
        if rule is None:
            if self.unknown_is_noop:
                return {"total_cents": total_cents, "discount_cents": 0}
            raise ValueError("unknown code")
        discount = rule(total_cents)
        return {"total_cents": total_cents - discount, "discount_cents": discount}


correct = Impl()

mutants = {
    "SAVE10 min spend is exclusive (> instead of >=)": Impl({"SAVE10": lambda t: (t * 10) // 100 if t > 1000 else 0}),
    "SAVE10 rounds instead of flooring": Impl({"SAVE10": lambda t: round(t * 10 / 100) if t >= 1000 else 0}),
    "SAVE10 ignores the minimum spend": Impl({"SAVE10": lambda t: (t * 10) // 100}),
    "FLAT5 can push the total below zero": Impl({"FLAT5": lambda t: 500}),
    "FREE only gives 99% off": Impl({"FREE": lambda t: int(t * 0.99)}),
    "unknown codes are silently ignored": Impl(unknown_is_noop=True),
    "negative totals are accepted": Impl(skip_range_check=True),
    "floats and bools are accepted": Impl(skip_type_check=True),
}
