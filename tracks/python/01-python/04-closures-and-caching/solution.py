import functools
import time


def once(fn):
    state = {}

    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        if "result" in state:
            return state["result"]
        if "error" in state:
            raise state["error"]
        try:
            state["result"] = fn(*args, **kwargs)
        except Exception as error:
            state["error"] = error
            raise
        return state["result"]

    return wrapper


def memoize(fn):
    cache = {}

    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        key = (args, tuple(sorted(kwargs.items())))
        if key not in cache:
            wrapper.calls += 1
            cache[key] = fn(*args, **kwargs)
        return cache[key]

    wrapper.calls = 0
    wrapper.clear = cache.clear
    return wrapper


def ttl_cache(seconds, now=time.monotonic):
    def decorate(fn):
        cache = {}

        @functools.wraps(fn)
        def wrapper(*args):
            entry = cache.get(args)
            if entry is not None and now() < entry[1]:
                return entry[0]
            value = fn(*args)
            cache[args] = (value, now() + seconds)
            return value

        return wrapper

    return decorate


def id_generator(prefix):
    counter = 0

    def next_id():
        nonlocal counter
        counter += 1
        return f"{prefix}-{counter}"

    return next_id
