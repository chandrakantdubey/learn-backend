class HttpError(Exception):
    def __init__(self, status, code, message=""):
        super().__init__(message or code)
        self.status = status
        self.code = code
        self.message = message or code


def read_json_body(headers, stream, limit=1048576):
    raise NotImplementedError("TODO: read_json_body")
