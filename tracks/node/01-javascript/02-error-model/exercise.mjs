export class AppError extends Error {
  // TODO: constructor(code, status, message, options)
}

export class NotFoundError extends AppError {
  // TODO
}

export class ValidationError extends AppError {
  // TODO
}

export class ConflictError extends AppError {
  // TODO
}

export function toErrorResponse(err) {
  throw new Error('TODO: implement toErrorResponse');
}
