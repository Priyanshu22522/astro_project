const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { pool } = require('../src/db/pool');
const { hashPassword, generateReferralCode } = require('../src/utils/crypto');
const { normalizeEmail, normalizePhone } = require('../src/utils/normalize');

async function seedAdmin() {
  const name = (process.env.SEED_ADMIN_NAME || 'Admin').trim();
  const email = normalizeEmail(process.env.SEED_ADMIN_EMAIL);
  const phone = normalizePhone(process.env.SEED_ADMIN_PHONE);
  const password = process.env.SEED_ADMIN_PASSWORD || '';

  if (!email && !phone) {
    throw new Error('Set SEED_ADMIN_EMAIL and/or SEED_ADMIN_PHONE in your environment before running seed:admin.');
  }
  if (password.length < 8) {
    throw new Error('Set SEED_ADMIN_PASSWORD (at least 8 characters) in your environment before running seed:admin.');
  }

  try {
    const passwordHash = await hashPassword(password);
    const existing = await pool.query(
      `SELECT id FROM users
       WHERE ($1::citext IS NOT NULL AND email = $1)
          OR ($2::text IS NOT NULL AND phone = $2)
       LIMIT 1`,
      [email, phone]
    );

    if (existing.rows[0]) {
      const updated = await pool.query(
        `UPDATE users
         SET name = COALESCE($2, name),
             email = COALESCE($3, email),
             phone = COALESCE($4, phone),
             password_hash = $5,
             role = 'admin',
             status = 'active'
         WHERE id = $1
         RETURNING id, role, status`,
        [existing.rows[0].id, name, email, phone, passwordHash]
      );
      console.log(`Updated existing user ${updated.rows[0].id} to role=admin.`);
    } else {
      const referralCode = generateReferralCode(8);
      const inserted = await pool.query(
        `INSERT INTO users (name, email, phone, password_hash, role, status, referral_code)
         VALUES ($1, $2, $3, $4, 'admin', 'active', $5)
         RETURNING id, role, status, referral_code`,
        [name, email, phone, passwordHash, referralCode]
      );
      console.log(`Created admin user ${inserted.rows[0].id} (referral_code=${inserted.rows[0].referral_code}).`);
    }
  } finally {
    await pool.end();
  }
}

seedAdmin().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
