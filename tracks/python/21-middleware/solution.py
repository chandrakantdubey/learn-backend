def compose(middlewares, final):
    middlewares = list(middlewares)

    def run(ctx):
        def dispatch(i):
            called = False

            def next_():
                nonlocal called
                if called:
                    raise RuntimeError("next() called multiple times")
                called = True
                return dispatch(i + 1)

            if i == len(middlewares):
                return final(ctx)
            return middlewares[i](ctx, next_)

        return dispatch(0)

    return run
