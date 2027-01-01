def check(impl, t):
    d = impl.apply_discount
    # SAVE10: boundary on both sides, and an input where floor and round differ.
    t.assertEqual(d(999, "SAVE10"), {"total_cents": 999, "discount_cents": 0})
    t.assertEqual(d(1000, "SAVE10"), {"total_cents": 900, "discount_cents": 100})
    t.assertEqual(d(1006, "SAVE10"), {"total_cents": 906, "discount_cents": 100})  # 100.6: floor 100, round 101
    # FLAT5: normal case and the clamp at zero.
    t.assertEqual(d(2000, "FLAT5"), {"total_cents": 1500, "discount_cents": 500})
    t.assertEqual(d(300, "FLAT5"), {"total_cents": 0, "discount_cents": 300})
    # FREE is exactly 100%.
    t.assertEqual(d(1234, "FREE"), {"total_cents": 0, "discount_cents": 1234})
    # Errors.
    with t.assertRaises(ValueError):
        d(1000, "BOGUS")
    with t.assertRaises(ValueError):
        d(-1, "FREE")
    with t.assertRaises(TypeError):
        d(10.5, "FREE")
    with t.assertRaises(TypeError):
        d(True, "FREE")
