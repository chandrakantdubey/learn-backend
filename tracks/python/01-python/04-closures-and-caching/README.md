# Closures, decorators and caching

A closure is a function that keeps access to variables from the scope where it was created. Python uses them everywhere: decorators, callbacks, factories. They are the simplest way to add caching, run-once initialization and counters without global state.

## Concepts

- Assigning to a variable from an enclosing function needs `nonlocal`. Without it, Python creates a new local variable.
- A **decorator** is a function that takes a function and returns a replacement. Use `functools.wraps` so the replacement keeps the original's `__name__` and docstring.
- `functools.lru_cache` and `functools.cache` memoize pure functions. They do not expire entries, so they are wrong for data that changes. A TTL cache needs a clock.
- Cache keys must be hashable. Tuples of arguments work. Lists and dicts do not.
- Inject the clock (`now`) so tests do not sleep.

## Your task

- `once(fn)` returns a function that calls `fn` on the first call and returns the same result on every later call, ignoring arguments. If the first call raises, every later call raises the same exception object, and `fn` is not called again.
- `memoize(fn)` caches results by `(args, tuple(sorted(kwargs.items())))`. It exposes `.calls` (how many times `fn` actually ran) and `.clear()`.
- `ttl_cache(seconds, now=time.monotonic)` is a decorator factory. The decorated function caches each result for `seconds`. An entry stored at `t` is stale when `now() >= t + seconds`. Exceptions are not cached. The wrapper keeps the wrapped function's `__name__` (use `functools.wraps`).
- `id_generator(prefix)` returns a function producing `"<prefix>-1"`, `"<prefix>-2"`, and so on. Separate generators are independent.

## Run

```bash
npm run py -- check 01.04
```

Background: [Node.js version](../../../node/01-javascript/04-closures-and-caching/README.md), [`functools`](https://docs.python.org/3/library/functools.html).
