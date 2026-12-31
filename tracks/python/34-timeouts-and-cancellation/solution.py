import asyncio


class AllFailed(Exception):
    def __init__(self, errors):
        super().__init__(f"all {len(errors)} calls failed")
        self.errors = errors


async def with_timeout(fn, timeout):
    try:
        async with asyncio.timeout(timeout):
            return await fn()
    except TimeoutError:
        raise TimeoutError(f"timed out after {timeout}s") from None


async def race(fns):
    tasks = [asyncio.ensure_future(fn()) for fn in fns]
    pending = set(tasks)
    try:
        while pending:
            done, pending = await asyncio.wait(pending, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                if task.exception() is None:
                    return task.result()
        raise AllFailed([t.exception() for t in tasks])
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
