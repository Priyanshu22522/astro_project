const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const { pool } = require('../src/db/pool');
const { normalizeEmail } = require('../src/utils/normalize');

async function setPremium() {
  const rawEmail = process.argv[2];
  const days = Math.max(1, Number.parseInt(process.argv[3] || '30', 10) || 30);
  const email = normalizeEmail(rawEmail);

  if (!email) {
    console.error('Usage: npm run premium -- user@example.com [days=30]');
    process.exit(1);
  }

  try {
    const { rows } = await pool.query(
      `UPDATE users
       SET premium_until = now() + ($2 || ' days')::interval
       WHERE email = $1
       RETURNING id, email::text AS email, premium_until`,
      [email, String(days)]
    );

    if (!rows[0]) {
      console.error(`No user found with email "${email}".`);
      process.exit(1);
    }

    console.log(
      `Activated premium for ${rows[0].email} (${days} days, until ${rows[0].premium_until.toISOString()}).`
    );
  } finally {
    await pool.end();
  }
}

setPremium().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
