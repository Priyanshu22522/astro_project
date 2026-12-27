const rateLimit = require('express-rate-limit');

function makeLimiter({ windowMs, max, code, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: { code, message },
      });
    },
  });
}

const apiLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
  code: 'RATE_LIMIT_EXCEEDED',
  message: 'Too many requests. Please try again later.',
});

const authLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  code: 'AUTH_RATE_LIMIT',
  message: 'Too many authentication attempts. Please try again later.',
});

const otpIpLimiter = makeLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  code: 'OTP_RATE_LIMIT',
  message: 'Too many OTP requests from this IP. Please try again later.',
});

module.exports = { apiLimiter, authLimiter, otpIpLimiter };
