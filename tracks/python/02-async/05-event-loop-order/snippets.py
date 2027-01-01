"""Four small programs. Predict the order each one appends to `log`."""
import asyncio


async def snippet_1(log):
    async def child():
        log.append("child start")
        await asyncio.sleep(0)
        log.append("child end")

    log.append("main start")
    task = asyncio.create_task(child())
    log.append("task created")
    await asyncio.sleep(0)
    log.append("main after yield")
    await task
    log.append("main end")


async def snippet_2(log):
    async def step(name):
        log.append(name)

    log.append("a")
    await step("b")          # awaited directly: no switch
    coro = step("never")     # created but never awaited
    coro.close()
    log.append("c")


async def snippet_3(log):
    loop = asyncio.get_running_loop()

    async def task_body():
        log.append("task")

    loop.call_soon(lambda: log.append("callback 1"))
    asyncio.create_task(task_body())
    loop.call_soon(lambda: log.append("callback 2"))
    log.append("sync")
    await asyncio.sleep(0)
    log.append("after sleep")


async def snippet_4(log):
    async def worker(name, steps):
        for i in range(steps):
            log.append(f"{name}{i}")
            await asyncio.sleep(0)

    await asyncio.gather(worker("x", 3), worker("y", 2))
    log.append("done")
