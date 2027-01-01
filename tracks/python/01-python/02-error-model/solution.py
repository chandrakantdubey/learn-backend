class AppError(Exception):
    def __init__(self, code, status, message):
        super().__init__(message)
        self.code = code
        self.status = status
        self.message = message


class NotFoundError(AppError):
    def __init__(self, resource, id):
        super().__init__("not_found", 404, f"{resource} {id} not found")


class ValidationError(AppError):
    def __init__(self, fields):
        super().__init__("validation_failed", 400, "validation failed")
        self.fields = list(fields)


class ConflictError(AppError):
    def __init__(self, message):
        super().__init__("conflict", 409, message)


def to_error_response(err):
    if isinstance(err, AppError):
        error = {"code": err.code, "message": err.message}
        if isinstance(err, ValidationError):
            error["fields"] = err.fields
        return err.status, {"error": error}
    return 500, {"error": {"code": "internal", "message": "Internal Server Error"}}


def wrap_not_found(resource, id, fn):
    try:
        return fn()
    except KeyError as missing:
        raise NotFoundError(resource, id) from missing
