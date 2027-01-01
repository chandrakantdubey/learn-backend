def csrf_token(session_id, secret):
    raise NotImplementedError("TODO: csrf_token")


def verify_csrf_token(session_id, token, secret):
    raise NotImplementedError("TODO: verify_csrf_token")


def check_provenance(method, headers, allowed_origins):
    raise NotImplementedError("TODO: check_provenance")


def csrf_protect(app, allowed_origins, secret=None, get_session_id=None):
    raise NotImplementedError("TODO: csrf_protect")
