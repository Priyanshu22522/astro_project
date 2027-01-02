const { verifyAccessToken } = require('../utils/crypto');
const { unauthorized, forbidden } = require('../utils/errors');
const { pool } = require('../db/pool');

function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token.trim();
}

async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(unauthorized('AUTH_REQUIRED', 'Missing Bearer access token'));
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch (err) {
      const code = err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
      return next(unauthorized(code, 'Invalid or expired access token'));
    }

    const { rows } = await pool.query(
      `SELECT id, role, status, email, phone, name
       FROM users
       WHERE id = $1`,
      [payload.sub]
    );

    const user = rows[0];
    if (!user || user.status === 'deleted') {
      return next(unauthorized('USER_NOT_FOUND', 'Account no longer exists'));
    }
    if (user.status === 'blocked') {
      return next(forbidden('ACCOUNT_BLOCKED', 'Your account has been suspended'));
    }

    req.user = {
      id: user.id,
      role: user.role,
      status: user.status,
      email: user.email,
      phone: user.phone,
      name: user.name,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

async function optionalAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) return next();
  return requireAuth(req, res, next);
}

function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(unauthorized('AUTH_REQUIRED', 'Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        forbidden('FORBIDDEN', 'You do not have permission to access this resource.')
      );
    }
    return next();
  };
}

module.exports = { requireAuth, optionalAuth, requireRole, extractBearerToken };
