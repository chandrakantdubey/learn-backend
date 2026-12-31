// The correct implementation and seven mutants. Read this to understand the spec;
// resist the urge to read the mutants until your own check stops finding them.
const RULES = {
  SAVE10: (total) => (total >= 1000 ? Math.floor((total * 10) / 100) : 0),
  FLAT5: (total) => Math.min(total, 500),
  FREE: (total) => total,
};

function make(overrides = {}) {
  const rules = { ...RULES, ...overrides.rules };
  return {
    applyDiscount(totalCents, code) {
      if (!overrides.skipValidation && (!Number.isInteger(totalCents) || totalCents < 0)) {
        throw new RangeError('totalCents must be a non-negative integer');
      }
      const rule = rules[code];
      if (!rule) {
        if (overrides.unknownIsNoop) return { totalCents, discountCents: 0 };
        throw new Error('unknown code');
      }
      const discountCents = rule(totalCents);
      return { totalCents: totalCents - discountCents, discountCents };
    },
  };
}

export const correct = make();

export const mutants = {
  'SAVE10 min spend is exclusive (> instead of >=)': make({ rules: { SAVE10: (t) => (t > 1000 ? Math.floor((t * 10) / 100) : 0) } }),
  'SAVE10 rounds instead of flooring': make({ rules: { SAVE10: (t) => (t >= 1000 ? Math.round((t * 10) / 100) : 0) } }),
  'SAVE10 ignores the minimum spend': make({ rules: { SAVE10: (t) => Math.floor((t * 10) / 100) } }),
  'FLAT5 can push the total below zero': make({ rules: { FLAT5: () => 500 } }),
  'FREE only gives 99% off': make({ rules: { FREE: (t) => Math.floor(t * 0.99) } }),
  'unknown codes are silently ignored': make({ unknownIsNoop: true }),
  'negative or fractional totals are accepted': make({ skipValidation: true }),
};
