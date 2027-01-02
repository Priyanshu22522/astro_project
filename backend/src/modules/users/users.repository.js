async function getUserById(db, userId) {
  const { rows } = await db.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [userId]);
  return rows[0] || null;
}

async function findConflictingUser(db, userId, { email = null, phone = null }) {
  const { rows } = await db.query(
    `SELECT id, email, phone
     FROM users
     WHERE id <> $1
       AND (
         ($2::citext IS NOT NULL AND email = $2)
         OR ($3::text IS NOT NULL AND phone = $3)
       )
     LIMIT 1`,
    [userId, email, phone]
  );
  return rows[0] || null;
}

async function updateUserProfile(db, userId, fields) {
  const sets = [];
  const values = [userId];
  let idx = 2;

  if (fields.name !== undefined) {
    sets.push(`name = $${idx++}`);
    values.push(fields.name);
  }
  if (fields.email !== undefined) {
    sets.push(`email = $${idx++}`);
    values.push(fields.email);
    if (fields.resetEmailVerified) {
      sets.push('email_verified_at = NULL');
    }
  }
  if (fields.phone !== undefined) {
    sets.push(`phone = $${idx++}`);
    values.push(fields.phone);
    if (fields.resetPhoneVerified) {
      sets.push('phone_verified_at = NULL');
    }
  }
  if (fields.rememberDevice !== undefined) {
    sets.push(`remember_device = $${idx++}`);
    values.push(fields.rememberDevice);
  }
  if (fields.language !== undefined) {
    sets.push(`language = $${idx++}`);
    values.push(fields.language);
  }

  const { rows } = await db.query(
    `UPDATE users SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
    values
  );
  return rows[0];
}

async function getBirthProfile(db, userId) {
  const { rows } = await db.query('SELECT * FROM birth_profiles WHERE user_id = $1 LIMIT 1', [userId]);
  return rows[0] || null;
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

async function listAddresses(db, userId) {
  const { rows } = await db.query(
    `SELECT * FROM addresses
     WHERE user_id = $1
     ORDER BY is_default DESC, created_at DESC`,
    [userId]
  );
  return rows;
}

async function clearDefaultAddress(db, userId) {
  await db.query('UPDATE addresses SET is_default = false WHERE user_id = $1 AND is_default = true', [
    userId,
  ]);
}

async function createAddress(db, userId, addr) {
  const { rows } = await db.query(
    `INSERT INTO addresses (user_id, name, phone, line1, line2, city, state, pincode, is_default)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [
      userId,
      addr.name,
      addr.phone,
      addr.line1,
      addr.line2 || null,
      addr.city,
      addr.state,
      addr.pincode,
      Boolean(addr.isDefault),
    ]
  );
  return rows[0];
}

async function getAddressByIdForUser(db, userId, addressId) {
  const { rows } = await db.query(
    'SELECT * FROM addresses WHERE id = $1 AND user_id = $2 LIMIT 1',
    [addressId, userId]
  );
  return rows[0] || null;
}

async function updateAddress(db, userId, addressId, fields) {
  const sets = [];
  const values = [addressId, userId];
  let idx = 3;
  const mapping = {
    name: 'name',
    phone: 'phone',
    line1: 'line1',
    line2: 'line2',
    city: 'city',
    state: 'state',
    pincode: 'pincode',
    isDefault: 'is_default',
  };

  for (const [key, col] of Object.entries(mapping)) {
    if (fields[key] !== undefined) {
      sets.push(`${col} = $${idx++}`);
      values.push(fields[key]);
    }
  }

  const { rows } = await db.query(
    `UPDATE addresses
     SET ${sets.join(', ')}
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    values
  );
  return rows[0] || null;
}

async function deleteAddress(db, userId, addressId) {
  const { rows } = await db.query(
    'DELETE FROM addresses WHERE id = $1 AND user_id = $2 RETURNING id, is_default',
    [addressId, userId]
  );
  return rows[0] || null;
}

async function getDashboardCounts(db, userId) {
  const { rows } = await db.query(
    `SELECT
       (SELECT count(*)::int FROM addresses WHERE user_id = $1) AS address_count,
       (SELECT count(*)::int FROM refresh_tokens
        WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()) AS active_session_count,
       (SELECT count(*)::int FROM users WHERE referred_by = $1) AS referral_count`,
    [userId]
  );
  return rows[0];
}

module.exports = {
  getUserById,
  findConflictingUser,
  updateUserProfile,
  getBirthProfile,
  upsertBirthProfile,
  listAddresses,
  clearDefaultAddress,
  createAddress,
  getAddressByIdForUser,
  updateAddress,
  deleteAddress,
  getDashboardCounts,
};
