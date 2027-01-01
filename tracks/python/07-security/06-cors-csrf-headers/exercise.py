def build_cors_headers(request, config):
    raise NotImplementedError("TODO: build_cors_headers")


def security_headers(hsts=False):
    raise NotImplementedError("TODO: security_headers")


def is_same_origin_request(method, headers, allowed_origins):
    raise NotImplementedError("TODO: is_same_origin_request")
