const { env } = require('../../config/env');
const { withTransaction } = require('../../db/pool');
const { sendOtpSms } = require('../../integrations/sms');
const { sendOtpEmail } = require('../../integrations/email');
const {
  hashPassword,
  verifyPassword,
  generateOtpCode,
  hashOtp,
  timingSafeHexEqual,
  generateRefreshToken,
  hashRefreshToken,
  generateReferralCode,
  signAccessToken,
} = require('../../utils/crypto');
const {
  badRequest,
  unauthorized,
  forbidden,
  conflict,
  tooManyRequests,
} = require('../../utils/errors');
const {
  normalizeEmail,
  normalizePhone,
  detectIdentifierChannel,
  normalizeReferralCode,
  normalizeBirthProfileInput,
  formatPublicUser,
  formatBirthProfile,
} = require('../../utils/normalize');
const repo = require('./auth.repository');

const MAX_OTP_ATTEMPTS = 5;

async function generateUniqueReferralCode(db) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateReferralCode(8);
    const existing = await repo.findUserByReferralCode(db, code);
    if (!existing) return code;
  }
  return generateReferralCode(10);
}

async function issueSession(db, user, { userAgent = null, ipAddress = null } = {}) {
  const accessToken = signAccessToken(user);
  const rawRefreshToken = generateRefreshToken();
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const refreshRecord = await repo.createRefreshToken(db, {
    userId: user.id,
    tokenHash,
    userAgent,
    ipAddress,
    ttlDays: env.REFRESH_TOKEN_DAYS,
  });

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    refreshExpiresAt: refreshRecord.expires_at,
  };
}

function resolveDestination(payload) {
  if (payload.email) {
    return { channel: 'email', destination: normalizeEmail(payload.email) };
  }
  if (payload.phone) {
    return { channel: 'phone', destination: normalizePhone(payload.phone) };
  }
  const detected = detectIdentifierChannel(payload.destination || payload.identifier);
  return { channel: detected.channel, destination: detected.value };
}

async function registerUser(input, meta = {}) {
  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);
  const referralCodeInput = normalizeReferralCode(input.referralCode);
  const birthProfileInput = input.birthProfile
    ? normalizeBirthProfileInput(input.birthProfile)
    : null;

  const passwordHash = await hashPassword(input.password);

  return withTransaction(async (client) => {
    const existing = await repo.findUserByEmailOrPhone(client, { email, phone });
    if (existing) {
      if (email && existing.email && String(existing.email).toLowerCase() === email) {
        throw conflict('EMAIL_EXISTS', 'An account with this email already exists.');
      }
      if (phone && existing.phone === phone) {
        throw conflict('PHONE_EXISTS', 'An account with this phone number already exists.');
      }
      throw conflict('USER_EXISTS', 'An account with these details already exists.');
    }

    let referredBy = null;
    if (referralCodeInput) {
      const referrer = await repo.findUserByReferralCode(client, referralCodeInput);
      if (!referrer) {
        throw badRequest('INVALID_REFERRAL_CODE', 'The referral code is invalid.');
      }
      referredBy = referrer.id;
    }

    const referralCode = await generateUniqueReferralCode(client);
    const user = await repo.createUser(client, {
      name: input.name,
      email,
      phone,
      passwordHash,
      referralCode,
      referredBy,
      rememberDevice: Boolean(input.rememberDevice ?? birthProfileInput?.rememberOnDevice ?? false),
    });

    let birthProfileRow = null;
    if (birthProfileInput) {
      birthProfileRow = await repo.upsertBirthProfile(client, user.id, {
        ...birthProfileInput,
        fullName: birthProfileInput.fullName || input.name,
      });
    }

    const session = await issueSession(client, user, meta);
    await repo.writeAuditLog(client, {
      actorId: user.id,
      action: 'auth.register',
      entity: 'user',
      entityId: user.id,
      diff: { hasEmail: Boolean(email), hasPhone: Boolean(phone), hasBirthProfile: Boolean(birthProfileRow) },
    });

    return {
      user: formatPublicUser(user),
      birthProfile: formatBirthProfile(birthProfileRow),
      session,
      isNewUser: true,
    };
  });
}

async function loginWithPassword(input, meta = {}) {
  const { channel, destination } = resolveDestination(input);

  const user = await repo.findUserByEmailOrPhone(repo.pool, {
    email: channel === 'email' ? destination : null,
    phone: channel === 'phone' ? destination : null,
  });

  if (!user || user.status === 'deleted') {
    throw unauthorized('INVALID_CREDENTIALS', 'Invalid credentials.');
  }
  if (user.status === 'blocked') {
    throw forbidden('ACCOUNT_BLOCKED', 'Your account has been suspended.');
  }
  if (!user.password_hash) {
    throw unauthorized('PASSWORD_NOT_SET', 'This account uses OTP login. Please sign in with OTP or set a password.');
  }

  const valid = await verifyPassword(input.password, user.password_hash);
  if (!valid) {
    throw unauthorized('INVALID_CREDENTIALS', 'Invalid credentials.');
  }

  return withTransaction(async (client) => {
    const updatedUser = await repo.updateLastLogin(client, user.id);
    const session = await issueSession(client, updatedUser, meta);
    const bpRes = await client.query('SELECT * FROM birth_profiles WHERE user_id = $1', [user.id]);

    return {
      user: formatPublicUser(updatedUser),
      birthProfile: formatBirthProfile(bpRes.rows[0] || null),
      session,
    };
  });
}

async function requestOtp(input) {
  const { channel, destination } = resolveDestination(input);
  const purpose = input.purpose || 'login';

  const code = generateOtpCode();
  const codeHash = hashOtp(destination, purpose, code);

  const otpRecord = await withTransaction(async (client) => {
    const recentMinute = await repo.countRecentOtps(client, destination, purpose, '1 minute');
    if (recentMinute >= 1) {
      throw tooManyRequests('OTP_COOLDOWN', 'Please wait 1 minute before requesting another OTP.');
    }

    const recentHour = await repo.countRecentOtps(client, destination, purpose, '1 hour');
    if (recentHour >= 5) {
      throw tooManyRequests('OTP_HOURLY_LIMIT', 'Maximum OTP requests reached for this hour.');
    }

    return repo.createOtp(client, {
      destination,
      channel,
      purpose,
      codeHash,
      ttlMinutes: env.OTP_TTL_MINUTES,
    });
  });

  const delivery =
    channel === 'email'
      ? await sendOtpEmail({ to: destination, code, ttlMinutes: env.OTP_TTL_MINUTES })
      : await sendOtpSms({ to: destination, code, ttlMinutes: env.OTP_TTL_MINUTES });

  const responseData = {
    channel,
    purpose,
    expiresAt: otpRecord.expires_at,
    delivered: delivery.delivered,
    provider: delivery.provider,
  };

  if (env.enableDevOtpResponse && delivery.devCode) {
    responseData.devOtp = delivery.devCode;
  }

  return responseData;
}

async function verifyOtp(input, meta = {}) {
  const { channel, destination } = resolveDestination(input);
  const purpose = input.purpose || 'login';
  const expectedHash = hashOtp(destination, purpose, input.code);

  return withTransaction(async (client) => {
    const otp = await repo.findLatestActiveOtpForUpdate(client, destination, purpose);
    if (!otp) {
      throw unauthorized('OTP_NOT_FOUND', 'No active OTP found. Please request a new one.');
    }

    if (new Date(otp.expires_at).getTime() <= Date.now()) {
      await repo.consumeOtp(client, otp.id);
      throw unauthorized('OTP_EXPIRED', 'OTP has expired. Please request a new one.');
    }

    if (otp.attempts >= MAX_OTP_ATTEMPTS) {
      await repo.consumeOtp(client, otp.id);
      throw tooManyRequests('OTP_MAX_ATTEMPTS', 'Too many invalid attempts. Please request a new OTP.');
    }

    if (!timingSafeHexEqual(otp.code_hash, expectedHash)) {
      const updated = await repo.incrementOtpAttempts(client, otp.id, MAX_OTP_ATTEMPTS);
      if (updated.attempts >= MAX_OTP_ATTEMPTS) {
        throw tooManyRequests('OTP_MAX_ATTEMPTS', 'Too many invalid attempts. Please request a new OTP.');
      }
      throw unauthorized('OTP_INVALID', 'Invalid OTP code.');
    }

    await repo.consumeOtp(client, otp.id);

    if (purpose === 'verify_email' || purpose === 'verify_phone') {
      const existing = await repo.findUserByEmailOrPhone(client, {
        email: channel === 'email' ? destination : null,
        phone: channel === 'phone' ? destination : null,
      });
      if (!existing) {
        throw unauthorized('USER_NOT_FOUND', 'Account not found for verification.');
      }
      const updatedUser = await repo.updateLastLogin(client, existing.id, {
        markEmailVerified: purpose === 'verify_email',
        markPhoneVerified: purpose === 'verify_phone',
      });
      return {
        verified: true,
        user: formatPublicUser(updatedUser),
      };
    }

    // purpose === 'login' (register or sign in)
    let user = await repo.findUserByEmailOrPhone(client, {
      email: channel === 'email' ? destination : null,
      phone: channel === 'phone' ? destination : null,
    });
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      let referredBy = null;
      const referralCodeInput = normalizeReferralCode(input.referralCode);
      if (referralCodeInput) {
        const referrer = await repo.findUserByReferralCode(client, referralCodeInput);
        if (!referrer) {
          throw badRequest('INVALID_REFERRAL_CODE', 'The referral code is invalid.');
        }
        referredBy = referrer.id;
      }

      const referralCode = await generateUniqueReferralCode(client);
      user = await repo.createUser(client, {
        name: input.name || null,
        email: channel === 'email' ? destination : null,
        phone: channel === 'phone' ? destination : null,
        emailVerifiedAt: channel === 'email' ? new Date() : null,
        phoneVerifiedAt: channel === 'phone' ? new Date() : null,
        referralCode,
        referredBy,
        rememberDevice: Boolean(input.rememberDevice ?? false),
      });

      await repo.writeAuditLog(client, {
        actorId: user.id,
        action: 'auth.otp_register',
        entity: 'user',
        entityId: user.id,
        diff: { channel },
      });
    } else {
      if (user.status === 'blocked') {
        throw forbidden('ACCOUNT_BLOCKED', 'Your account has been suspended.');
      }
      if (user.status === 'deleted') {
        throw unauthorized('USER_NOT_FOUND', 'Account no longer exists.');
      }
      user = await repo.updateLastLogin(client, user.id, {
        markEmailVerified: channel === 'email',
        markPhoneVerified: channel === 'phone',
      });
    }

    let birthProfileRow = null;
    if (input.birthProfile) {
      const normalizedBp = normalizeBirthProfileInput(input.birthProfile);
      birthProfileRow = await repo.upsertBirthProfile(client, user.id, {
        ...normalizedBp,
        fullName: normalizedBp.fullName || user.name || input.name || null,
      });
    } else {
      const bpRes = await client.query('SELECT * FROM birth_profiles WHERE user_id = $1', [user.id]);
      birthProfileRow = bpRes.rows[0] || null;
    }

    const session = await issueSession(client, user, meta);

    return {
      user: formatPublicUser(user),
      birthProfile: formatBirthProfile(birthProfileRow),
      session,
      isNewUser,
    };
  });
}

async function rotateRefreshToken(rawRefreshToken, meta = {}) {
  if (!rawRefreshToken) {
    throw unauthorized('REFRESH_TOKEN_MISSING', 'Refresh token is required.');
  }

  const tokenHash = hashRefreshToken(rawRefreshToken);

  return withTransaction(async (client) => {
    const existing = await repo.findRefreshTokenForUpdate(client, tokenHash);
    if (!existing) {
      throw unauthorized('INVALID_REFRESH_TOKEN', 'Invalid refresh token.');
    }

    if (existing.revoked_at) {
      // Possible token reuse: revoke all active sessions for safety.
      await repo.revokeAllUserRefreshTokens(client, existing.user_id);
      throw unauthorized('REFRESH_TOKEN_REVOKED', 'Refresh token has been revoked. Please sign in again.');
    }

    if (new Date(existing.expires_at).getTime() <= Date.now()) {
      await repo.revokeRefreshToken(client, tokenHash);
      throw unauthorized('REFRESH_TOKEN_EXPIRED', 'Refresh token has expired. Please sign in again.');
    }

    if (existing.user_status !== 'active') {
      await repo.revokeAllUserRefreshTokens(client, existing.user_id);
      throw forbidden('ACCOUNT_INACTIVE', 'Your account is not active.');
    }

    await repo.revokeRefreshToken(client, tokenHash);
    const user = await repo.findUserById(client, existing.user_id);
    const session = await issueSession(client, user, meta);

    return {
      user: formatPublicUser(user),
      session,
    };
  });
}

async function logout({ rawRefreshToken = null, userId = null, allDevices = false }) {
  await withTransaction(async (client) => {
    if (allDevices && userId) {
      await repo.revokeAllUserRefreshTokens(client, userId);
      return;
    }
    if (rawRefreshToken) {
      await repo.revokeRefreshToken(client, hashRefreshToken(rawRefreshToken));
    }
  });
  return { loggedOut: true };
}

async function changePassword(userId, { currentPassword, newPassword }, currentRawRefreshToken = null) {
  return withTransaction(async (client) => {
    const user = await repo.findUserById(client, userId);
    if (!user) {
      throw unauthorized('USER_NOT_FOUND', 'Account not found.');
    }

    if (user.password_hash) {
      if (!currentPassword) {
        throw badRequest('CURRENT_PASSWORD_REQUIRED', 'Current password is required.');
      }
      const valid = await verifyPassword(currentPassword, user.password_hash);
      if (!valid) {
        throw unauthorized('INVALID_PASSWORD', 'Current password is incorrect.');
      }
    }

    const newHash = await hashPassword(newPassword);
    await repo.updatePasswordHash(client, userId, newHash);

    const exceptHash = currentRawRefreshToken ? hashRefreshToken(currentRawRefreshToken) : null;
    await repo.revokeAllUserRefreshTokens(client, userId, exceptHash);
    await repo.writeAuditLog(client, {
      actorId: userId,
      action: 'auth.change_password',
      entity: 'user',
      entityId: userId,
    });

    return { passwordUpdated: true };
  });
}

module.exports = {
  registerUser,
  loginWithPassword,
  requestOtp,
  verifyOtp,
  rotateRefreshToken,
  logout,
  changePassword,
};
