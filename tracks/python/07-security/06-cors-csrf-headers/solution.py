def build_cors_headers(request, config):
    allowed = config["allowed_origins"]
    credentials = config.get("allow_credentials", False)
    methods = config.get("allowed_methods", ["GET", "POST", "PUT", "PATCH", "DELETE"])
    allowed_headers = config.get("allowed_headers", ["content-type", "authorization"])
    max_age = config.get("max_age", 600)
    expose = config.get("expose_headers", [])
    wildcard = "*" in allowed
    if wildcard and credentials:
        raise ValueError("a wildcard origin cannot be combined with credentials")
    origin = request.get("origin")
    if not origin:
        return {}
    if not wildcard and origin not in allowed:
        return {"Vary": "Origin"}
    headers = {"Access-Control-Allow-Origin": "*"} if wildcard else {"Access-Control-Allow-Origin": origin, "Vary": "Origin"}
    if credentials:
        headers["Access-Control-Allow-Credentials"] = "true"
    if expose:
        headers["Access-Control-Expose-Headers"] = ", ".join(expose)
    if request.get("method") == "OPTIONS":
        headers["Access-Control-Allow-Methods"] = ", ".join(methods)
        headers["Access-Control-Allow-Headers"] = ", ".join(allowed_headers)
        headers["Access-Control-Max-Age"] = str(max_age)
    return headers


def security_headers(hsts=False):
    headers = {
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
        "X-Frame-Options": "DENY",
    }
    if hsts:
        headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return headers


def is_same_origin_request(method, headers, allowed_origins):
    if method.upper() in ("GET", "HEAD", "OPTIONS"):
        return True
    site = headers.get("sec-fetch-site")
    if site is not None:
        return site in ("same-origin", "none")
    origin = headers.get("origin")
    if origin is not None:
        return origin in allowed_origins
    return False
