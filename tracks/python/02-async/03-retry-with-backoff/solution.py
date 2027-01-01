def retry(fn, attempts, base, cap, sleep, rand, retry_on=(Exception,)):
    for attempt in range(attempts):
        try:
            return fn()
        except retry_on:
            if attempt == attempts - 1:
                raise
            sleep(rand() * min(cap, base * 2 ** attempt))
