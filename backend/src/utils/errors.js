class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
    Error.captureStackTrace?.(this, this.constructor);
  }
}

const badRequest = (code, message, details) => new AppError(400, code, message, details);
const unauthorized = (code = 'UNAUTHORIZED', message = 'Authentication required') =>
  new AppError(401, code, message);
const forbidden = (code = 'FORBIDDEN', message = 'You do not have permission to perform this action') =>
  new AppError(403, code, message);
const notFound = (code = 'NOT_FOUND', message = 'Resource not found') =>
  new AppError(404, code, message);
const conflict = (code = 'CONFLICT', message = 'Resource already exists') =>
  new AppError(409, code, message);
const tooManyRequests = (code = 'RATE_LIMIT_EXCEEDED', message = 'Too many requests. Please try again later.') =>
  new AppError(429, code, message);
const badGateway = (code = 'PROVIDER_ERROR', message = 'External provider request failed') =>
  new AppError(502, code, message);

module.exports = {
  AppError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  tooManyRequests,
  badGateway,
};
