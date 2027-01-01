import asyncio


async def map_limit(items, fn, limit):
    if limit < 1:
        raise ValueError("limit must be at least 1")
    items = list(items)
    results = [None] * len(items)
    pending = iter(range(len(items)))

    async def worker():
        for index in pending:
            results[index] = await fn(items[index])

    try:
        async with asyncio.TaskGroup() as group:
            for _ in range(min(limit, len(items))):
                group.create_task(worker())
    except* Exception as eg:
        raise eg.exceptions[0]
    return results
