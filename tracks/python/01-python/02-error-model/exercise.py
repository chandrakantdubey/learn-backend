class AppError(Exception):
    def __init__(self, code, status, message):
        raise NotImplementedError("TODO: AppError")


class NotFoundError(AppError):
    def __init__(self, resource, id):
        raise NotImplementedError("TODO: NotFoundError")


class ValidationError(AppError):
    def __init__(self, fields):
        raise NotImplementedError("TODO: ValidationError")


class ConflictError(AppError):
    def __init__(self, message):
        raise NotImplementedError("TODO: ConflictError")


def to_error_response(err):
    raise NotImplementedError("TODO: to_error_response")


def wrap_not_found(resource, id, fn):
    raise NotImplementedError("TODO: wrap_not_found")
