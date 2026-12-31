class AllFailed(Exception):
    def __init__(self, errors):
        super().__init__(f"all {len(errors)} calls failed")
        self.errors = errors


async def with_timeout(fn, timeout):
    raise NotImplementedError("TODO: with_timeout")


async def race(fns):
    raise NotImplementedError("TODO: race")
