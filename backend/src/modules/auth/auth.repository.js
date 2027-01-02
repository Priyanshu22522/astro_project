const { pool } = require('../../db/pool');

async function findUserByEmailOrPhone(db, { email = null, phone = null }) {
  const { rows } = await db.query(
    `SELECT *
     FROM users
     WHERE ($1::citext IS NOT NULL AND email = $1)
        OR ($2::text IS NOT NULL AND phone = $2)
     LIMIT 1`,
    [email, phone]
  );
  return rows[0] || null;
}

async function findUserById(db, id) {
  const { rows } = await db.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
  return rows[0] || null;
}

async function findUserByReferralCode(db, referralCode) {
  const { rows } = await db.query(
    `SELECT id FROM users WHERE referral_code = $1 AND status = 'active' LIMIT 1`,
    [referralCode]
  );
  return rows[0] || null;
}

async function createUser(
  db,
  {
    name = null,
    email = null,
    phone = null,
    passwordHash = null,
    role = 'customer',
    language = 'en',
    phoneVerifiedAt = null,
    emailVerifiedAt = null,
    referralCode,
    referredBy = null,
    rememberDevice = false,
  }
) {
  const { rows } = await db.query(
    `INSERT INTO users (
       name, email, phone, password_hash, role, language,
       phone_verified_at, email_verified_at,
       referral_code, referred_by, remember_device, last_login_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now())
     RETURNING *`,
    [
      name,
      email,
      phone,
      passwordHash,
      role,
      language,
      phoneVerifiedAt,
      emailVerifiedAt,
      referralCode,
      referredBy,
      rememberDevice,
    ]
  );
  return rows[0];
}

async function updateLastLogin(db, userId, { markPhoneVerified = false, markEmailVerified = false } = {}) {
  const { rows } = await db.query(
    `UPDATE users
     SET last_login_at = now(),
         phone_verified_at = CASE WHEN $2 THEN COALESCE(phone_verified_at, now()) ELSE phone_verified_at END,
         email_verified_at = CASE WHEN $3 THEN COALESCE(email_verified_at, now()) ELSE email_verified_at END
     WHERE id = $1
     RETURNING *`,
    [userId, markPhoneVerified, markEmailVerified]
  );
  return rows[0];
}

async function updatePasswordHash(db, userId, passwordHash) {
  await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, passwordHash]);
}

async function upsertBirthProfile(db, userId, bp) {
  const { rows } = await db.query(
    `INSERT INTO birth_profiles (
       user_id, full_name, dob, birth_time, gender,
       place_id, place_name, admin1, country,
       latitude, longitude, timezone, remember_on_device
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     ON CONFLICT (user_id)
     DO UPDATE SET
       full_name = EXCLUDED.full_name,
       dob = EXCLUDED.dob,
       birth_time = EXCLUDED.birth_time,
       gender = COALESCE(EXCLUDED.gender, birth_profiles.gender),
       place_id = EXCLUDED.place_id,
       place_name = EXCLUDED.place_name,
       admin1 = EXCLUDED.admin1,
       country = EXCLUDED.country,
       latitude = EXCLUDED.latitude,
       longitude = EXCLUDED.longitude,
       timezone = EXCLUDED.timezone,
       remember_on_device = EXCLUDED.remember_on_device,
       updated_at = now()
     RETURNING *`,
    [
      userId,
      bp.fullName,
      bp.dob,
      bp.birthTime,
      bp.gender || null,
      bp.placeId,
      bp.placeName,
      bp.admin1,
      bp.country,
      bp.latitude,
      bp.longitude,
      bp.timezone,
      bp.rememberOnDevice,
    ]
  );
  return rows[0];
}

async function countRecentOtps(db, destination, purpose, intervalLiteral) {
  const { rows } = await db.query(
    `SELECT count(*)::int AS cnt
     FROM otps
     WHERE destination = $1
       AND purpose = $2
       AND created_at > now() - $3::interval`,
    [destination, purpose, intervalLiteral]
  );
  return rows[0].cnt;
}

async function createOtp(db, { destination, channel, purpose, codeHash, ttlMinutes }) {
  const { rows } = await db.query(
    `INSERT INTO otps (destination, channel, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, $4, now() + ($5 || ' minutes')::interval)
     RETURNING id, expires_at`,
    [destination, channel, purpose, codeHash, String(ttlMinutes)]
  );
  return rows[0];
}

async function findLatestActiveOtpForUpdate(db, destination, purpose) {
  const { rows } = await db.query(
    `SELECT *
     FROM otps
     WHERE destination = $1
       AND purpose = $2
       AND consumed_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1
     FOR UPDATE`,
    [destination, purpose]
  );
  return rows[0] || null;
}

async function incrementOtpAttempts(db, otpId, maxAttempts = 5) {
  const { rows } = await db.query(
    `UPDATE otps
     SET attempts = attempts + 1,
         consumed_at = CASE WHEN attempts + 1 >= $2 THEN now() ELSE consumed_at END
     WHERE id = $1
     RETURNING attempts, consumed_at`,
    [otpId, maxAttempts]
  );
  return rows[0];
}

async function consumeOtp(db, otpId) {
  await db.query('UPDATE otps SET consumed_at = now() WHERE id = $1', [otpId]);
}

async function createRefreshToken(db, { userId, tokenHash, userAgent = null, ipAddress = null, ttlDays }) {
  const { rows } = await db.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, now() + ($5 || ' days')::interval)
     RETURNING id, expires_at`,
    [userId, tokenHash, userAgent, ipAddress, String(ttlDays)]
  );
  return rows[0];
}

async function findRefreshTokenForUpdate(db, tokenHash) {
  const { rows } = await db.query(
    `SELECT rt.*, u.role AS user_role, u.status AS user_status
     FROM refresh_tokens rt
     JOIN users u ON u.id = rt.user_id
     WHERE rt.token_hash = $1
     LIMIT 1
     FOR UPDATE OF rt`,
    [tokenHash]
  );
  return rows[0] || null;
}

async function revokeRefreshToken(db, tokenHash) {
  const { rowCount } = await db.query(
    `UPDATE refresh_tokens
     SET revoked_at = now()
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [tokenHash]
  );
  return rowCount;
}

async function revokeAllUserRefreshTokens(db, userId, exceptTokenHash = null) {
  await db.query(
    `UPDATE refresh_tokens
     SET revoked_at = now()
     WHERE user_id = $1
       AND revoked_at IS NULL
       AND ($2::text IS NULL OR token_hash <> $2)`,
    [userId, exceptTokenHash]
  );
}

async function writeAuditLog(db, { actorId = null, action, entity, entityId = null, diff = null }) {
  await db.query(
    `INSERT INTO audit_logs (actor_id, action, entity, entity_id, diff)
     VALUES ($1, $2, $3, $4, $5)`,
    [actorId, action, entity, entityId, diff ? JSON.stringify(diff) : null]
  );
}

module.exports = {
  pool,
  findUserByEmailOrPhone,
  findUserById,
  findUserByReferralCode,
  createUser,
  updateLastLogin,
  updatePasswordHash,
  upsertBirthProfile,
  countRecentOtps,
  createOtp,
  findLatestActiveOtpForUpdate,
  incrementOtpAttempts,
  consumeOtp,
  createRefreshToken,
  findRefreshTokenForUpdate,
  revokeRefreshToken,
  revokeAllUserRefreshTokens,
  writeAuditLog,
};
