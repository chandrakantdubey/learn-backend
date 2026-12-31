def make_etag(body):
    raise NotImplementedError("TODO: make_etag")


def format_http_date(unix_seconds):
    raise NotImplementedError("TODO: format_http_date")


def conditional_status(headers, etag, last_modified):
    raise NotImplementedError("TODO: conditional_status")
