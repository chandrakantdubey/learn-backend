def migrate(migrations, applied, execute, record):
    ordered = sorted(migrations, key=lambda m: m["version"])
    versions = [m["version"] for m in ordered]
    if len(set(versions)) != len(versions):
        raise ValueError("duplicate migration version")
    done = set(applied)
    unknown = done - set(versions)
    if unknown:
        raise ValueError(f"database has unknown versions {sorted(unknown)}")
    pending = [m for m in ordered if m["version"] not in done]
    if done and pending and pending[0]["version"] < max(done):
        raise ValueError("pending migration is older than an applied one")
    ran = []
    for migration in pending:
        execute(migration["sql"])
        record(migration["version"])
        ran.append(migration["version"])
    return ran
