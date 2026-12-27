const { badRequest } = require('../utils/errors');

function formatZodIssues(error) {
  return error.issues.map((issue) => ({
    path: issue.path.join('.'),
    message: issue.message,
  }));
}

function validate({ body, query, params } = {}) {
  return (req, res, next) => {
    try {
      if (body) {
        const result = body.safeParse(req.body);
        if (!result.success) {
          return next(
            badRequest('VALIDATION_ERROR', 'Invalid request body', formatZodIssues(result.error))
          );
        }
        req.body = result.data;
      }

      if (query) {
        const result = query.safeParse(req.query);
        if (!result.success) {
          return next(
            badRequest('VALIDATION_ERROR', 'Invalid query parameters', formatZodIssues(result.error))
          );
        }
        req.query = result.data;
      }

      if (params) {
        const result = params.safeParse(req.params);
        if (!result.success) {
          return next(
            badRequest('VALIDATION_ERROR', 'Invalid route parameters', formatZodIssues(result.error))
          );
        }
        req.params = result.data;
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = { validate };
