export function check(impl, assert) {
  const { applyDiscount } = impl;

  // SAVE10: boundary, rounding, minimum spend
  assert.deepEqual(applyDiscount(1000, 'SAVE10'), { totalCents: 900, discountCents: 100 });
  assert.deepEqual(applyDiscount(999, 'SAVE10'), { totalCents: 999, discountCents: 0 });
  assert.deepEqual(applyDiscount(1005, 'SAVE10'), { totalCents: 905, discountCents: 100 }); // 100.5 floors to 100
  assert.deepEqual(applyDiscount(2000, 'SAVE10'), { totalCents: 1800, discountCents: 200 });
  assert.deepEqual(applyDiscount(1006, 'SAVE10'), { totalCents: 906, discountCents: 100 });

  // FLAT5: normal and clamped at zero
  assert.deepEqual(applyDiscount(1000, 'FLAT5'), { totalCents: 500, discountCents: 500 });
  assert.deepEqual(applyDiscount(300, 'FLAT5'), { totalCents: 0, discountCents: 300 });
  assert.deepEqual(applyDiscount(0, 'FLAT5'), { totalCents: 0, discountCents: 0 });

  // FREE: everything, including an amount where 99% would leave a remainder
  assert.deepEqual(applyDiscount(12345, 'FREE'), { totalCents: 0, discountCents: 12345 });

  // Unknown codes throw
  assert.throws(() => applyDiscount(1000, 'NOPE'), /unknown code/);
  assert.throws(() => applyDiscount(1000, undefined), /unknown code/);

  // Input validation
  assert.throws(() => applyDiscount(-1, 'FLAT5'), RangeError);
  assert.throws(() => applyDiscount(10.5, 'FREE'), RangeError);
  assert.throws(() => applyDiscount('100', 'FREE'), RangeError);
}
