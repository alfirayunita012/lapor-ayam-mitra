export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export class ValidationError extends AppError {
  constructor(message) { super(400, message); }
}

export class NotFoundError extends AppError {
  constructor(message) { super(404, message); }
}

export class ConflictError extends AppError {
  constructor(message) { super(409, message); }
}

export class PayloadTooLargeError extends AppError {
  constructor(message) { super(413, message); }
}

export class ServiceUnavailableError extends AppError {
  constructor(message) { super(503, message); }
}
