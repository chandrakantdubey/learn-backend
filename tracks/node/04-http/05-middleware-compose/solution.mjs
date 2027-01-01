export function compose(middlewares) {
  if (!Array.isArray(middlewares) || middlewares.some((m) => typeof m !== 'function')) {
    throw new TypeError('middlewares must be an array of functions');
  }
  return async function run(ctx, last) {
    let index = -1;
    async function dispatch(i) {
      if (i <= index) throw new Error('next() called multiple times');
      index = i;
      const fn = i === middlewares.length ? last : middlewares[i];
      if (!fn) return undefined;
      return fn(ctx, () => dispatch(i + 1));
    }
    return dispatch(0);
  };
}
