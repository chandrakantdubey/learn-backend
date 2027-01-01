import asyncio

_DONE = object()


async def run_pipeline(source, handle, workers=3, maxsize=10):
    if workers < 1 or maxsize < 1:
        raise ValueError("workers and maxsize must be at least 1")
    queue = asyncio.Queue(maxsize=maxsize)
    outcomes = {}

    async def produce():
        index = 0
        async for item in source:
            await queue.put((index, item))
            index += 1
        for _ in range(workers):
            await queue.put(_DONE)

    async def consume():
        while True:
            entry = await queue.get()
            try:
                if entry is _DONE:
                    return
                index, item = entry
                try:
                    outcomes[index] = (True, await handle(item))
                except Exception as error:
                    outcomes[index] = (False, str(error))
            finally:
                queue.task_done()

    tasks = [asyncio.create_task(produce())] + [asyncio.create_task(consume()) for _ in range(workers)]
    try:
        await asyncio.gather(*tasks)
    finally:
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
    ordered = [outcomes[i] for i in sorted(outcomes)]
    results = [value for ok, value in ordered if ok]
    errors = [{"index": i, "error": outcomes[i][1]} for i in sorted(outcomes) if not outcomes[i][0]]
    return {"results": results, "errors": errors}
