def run_health(checks):
    names = [c["name"] for c in checks]
    if len(set(names)) != len(names):
        raise ValueError("duplicate check name")
    results = {}
    critical_down = optional_down = False
    for check in checks:
        try:
            check["fn"]()
            results[check["name"]] = {"status": "up"}
        except Exception as error:
            results[check["name"]] = {"status": "down", "error": str(error)}
            if check.get("critical", True):
                critical_down = True
            else:
                optional_down = True
    status = "down" if critical_down else "degraded" if optional_down else "ok"
    return {"status": status, "checks": results}


def http_status(report):
    return 503 if report["status"] == "down" else 200


def liveness():
    return {"status": "ok"}
