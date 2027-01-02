const express = require('express');
const { validate } = require('../../middleware/validate');
const { requireAuth, optionalAuth } = require('../../middleware/auth');
const { authLimiter, otpIpLimiter } = require('../../middleware/rateLimit');
const schema = require('./auth.schema');
const controller = require('./auth.controller');

const router = express.Router();

router.post('/register', authLimiter, validate({ body: schema.registerSchema }), controller.register);
router.post('/login', authLimiter, validate({ body: schema.loginSchema }), controller.login);
router.post('/admin/login', authLimiter, validate({ body: schema.loginSchema }), controller.adminLogin);
router.post('/otp/request', otpIpLimiter, validate({ body: schema.otpRequestSchema }), controller.requestOtp);
router.post('/otp/verify', authLimiter, validate({ body: schema.otpVerifySchema }), controller.verifyOtp);
router.post('/refresh', authLimiter, validate({ body: schema.refreshSchema }), controller.refresh);
router.post('/logout', optionalAuth, validate({ body: schema.logoutSchema }), controller.logout);
router.post(
  '/change-password',
  requireAuth,
  validate({ body: schema.changePasswordSchema }),
  controller.changePassword
);

module.exports = router;
