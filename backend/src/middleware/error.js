const { notFound } = require('../utils/errors');

function notFoundHandler(req, res, next) {
  next(notFound('ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
}

function errorHandler(err, req, res, _next) {
  // Handle PostgreSQL unique constraint violations safely
  let status = err.status || 500;
  let code = err.code;
  let message = err.message;

  if (err.code === '23505') {
    status = 409;
    code = 'DUPLICATE_RESOURCE';
    message = 'A record with this value already exists.';
  } else if (err.code === '22P02') {
    status = 400;
    code = 'INVALID_FORMAT';
    message = 'Invalid input format.';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Request body contains invalid JSON.';
  }

  if (req.log) {
    if (status >= 500) {
      req.log.error({ err: { name: err.name, code: err.code, message: err.message } }, 'Request error');
    } else {
      req.log.warn({ code, status }, 'Client error');
    }
  }

  const errorPayload = {
    code: code && status < 500 ? code : 'SERVER_ERROR',
    message: status < 500 ? message : 'Something went wrong',
  };

  if (status < 500 && err.details !== undefined) {
    errorPayload.details = err.details;
  }

  return res.status(status).json({
    success: false,
    error: errorPayload,
  });
}

module.exports = { notFoundHandler, errorHandler };
