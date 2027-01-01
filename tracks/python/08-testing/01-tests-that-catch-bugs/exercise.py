def check(impl, t):
    """Pin down impl.apply_discount(total_cents, code) using the TestCase `t`.

    Example:
        t.assertEqual(impl.apply_discount(2000, "SAVE10"), {"total_cents": 1800, "discount_cents": 200})
    """
