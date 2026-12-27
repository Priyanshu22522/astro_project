const { env } = require('../../config/env');
const { sendSuccess, sendCreated } = require('../../utils/response');
const authService = require('./auth.service');

function refreshCookieOptions() {
  const options = {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/api/v1/auth',
    maxAge: env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
  };
  if (env.cookieDomain) {
    options.domain = env.cookieDomain;
  }
  return options;
}

function clearRefreshCookie(res) {
  const options = {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: '/api/v1/auth',
  };
  if (env.cookieDomain) {
    options.domain = env.cookieDomain;
  }
  res.clearCookie(env.REFRESH_COOKIE_NAME, options);
}

function getRequestMeta(req) {
  return {
    userAgent: req.get('user-agent') || null,
    ipAddress: req.ip || null,
  };
}

function getRefreshTokenFromRequest(req) {
  const fromCookie = req.cookies?.[env.REFRESH_COOKIE_NAME];
  if (fromCookie) return fromCookie;
  if (env.ALLOW_BODY_REFRESH_TOKEN && req.body?.refreshToken) {
    return req.body.refreshToken;
  }
  return null;
}

function formatSessionResponse(session) {
  const data = {
    accessToken: session.accessToken,
    tokenType: 'Bearer',
    expiresIn: env.ACCESS_TOKEN_TTL,
  };
  if (env.ALLOW_BODY_REFRESH_TOKEN) {
    data.refreshToken = session.refreshToken;
  }
  return data;
}

async function register(req, res, next) {
  try {
    const result = await authService.registerUser(req.body, getRequestMeta(req));
    res.cookie(env.REFRESH_COOKIE_NAME, result.session.refreshToken, refreshCookieOptions());
    return sendCreated(res, {
      user: result.user,
      birthProfile: result.birthProfile,
      ...formatSessionResponse(result.session),
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const result = await authService.loginWithPassword(req.body, getRequestMeta(req));
    res.cookie(env.REFRESH_COOKIE_NAME, result.session.refreshToken, refreshCookieOptions());
    return sendSuccess(res, {
      user: result.user,
      birthProfile: result.birthProfile,
      ...formatSessionResponse(result.session),
    });
  } catch (err) {
    return next(err);
  }
}

async function requestOtp(req, res, next) {
  try {
    const result = await authService.requestOtp(req.body);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
}

async function verifyOtp(req, res, next) {
  try {
    const result = await authService.verifyOtp(req.body, getRequestMeta(req));
    if (result.session) {
      res.cookie(env.REFRESH_COOKIE_NAME, result.session.refreshToken, refreshCookieOptions());
      return sendSuccess(res, {
        user: result.user,
        birthProfile: result.birthProfile,
        isNewUser: result.isNewUser,
        ...formatSessionResponse(result.session),
      });
    }
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
}

async function refresh(req, res, next) {
  try {
    const rawRefreshToken = getRefreshTokenFromRequest(req);
    const result = await authService.rotateRefreshToken(rawRefreshToken, getRequestMeta(req));
    res.cookie(env.REFRESH_COOKIE_NAME, result.session.refreshToken, refreshCookieOptions());
    return sendSuccess(res, {
      user: result.user,
      ...formatSessionResponse(result.session),
    });
  } catch (err) {
    clearRefreshCookie(res);
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    const rawRefreshToken = getRefreshTokenFromRequest(req);
    const result = await authService.logout({
      rawRefreshToken,
      userId: req.user?.id || null,
      allDevices: Boolean(req.body?.allDevices),
    });
    clearRefreshCookie(res);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const rawRefreshToken = getRefreshTokenFromRequest(req);
    const result = await authService.changePassword(req.user.id, req.body, rawRefreshToken);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  requestOtp,
  verifyOtp,
  refresh,
  logout,
  changePassword,
};
