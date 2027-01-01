export class AppError extends Error {
  constructor(code, status, message, options) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
    this.status = status;
  }
}

export class NotFoundError extends AppError {
  constructor(resource, id, options) {
    super('not_found', 404, `${resource} ${id} not found`, options);
  }
}

export class ValidationError extends AppError {
  constructor(fields, options) {
    super('validation_failed', 400, 'Request validation failed', options);
    this.fields = fields;
  }
}

export class ConflictError extends AppError {
  constructor(message, options) {
    super('conflict', 409, message, options);
  }
}

export function toErrorResponse(err) {
  if (err instanceof AppError) {
    const body = { error: { code: err.code, message: err.message } };
    if (err instanceof ValidationError) body.fields = err.fields;
    return { status: err.status, body };
  }
  return { status: 500, body: { error: { code: 'internal', message: 'Internal Server Error' } } };
}
