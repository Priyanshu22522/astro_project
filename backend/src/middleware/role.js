const { unauthorized, forbidden } = require('../utils/errors');

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(unauthorized('AUTH_REQUIRED', 'Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(forbidden('FORBIDDEN', 'Insufficient permissions for this resource'));
    }
    return next();
  };
}

module.exports = { requireRole };
