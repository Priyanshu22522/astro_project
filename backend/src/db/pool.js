const { Pool, types } = require('pg');
const { env } = require('../config/env');

// BIGINT arrives as a string by default. Keep safe JS numbers for integer counts/paise.
types.setTypeParser(20, (val) => {
  const num = Number(val);
  return Number.isSafeInteger(num) ? num : val;
});

// Keep PostgreSQL DATE columns as exact YYYY-MM-DD strings to prevent IST/UTC day-shift bugs.
types.setTypeParser(1082, (val) => val);

function shouldUseSsl(connectionString) {
  return (
    connectionString.includes('neon.tech') ||
    connectionString.includes('sslmode=require') ||
    connectionString.includes('sslmode=verify-full')
  );
}

function createPool(connectionString = env.DATABASE_URL, max = env.DB_POOL_MAX) {
  const useSsl = shouldUseSsl(connectionString);
  return new Pool({
    connectionString,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    ...(useSsl ? { ssl: { rejectUnauthorized: true } } : {}),
  });
}

const pool = createPool();

async function withTransaction(work, targetPool = pool) {
  const client = await targetPool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function checkDatabaseReady() {
  await pool.query('SELECT 1 AS ok');
  return true;
}

module.exports = {
  pool,
  createPool,
  withTransaction,
  checkDatabaseReady,
  shouldUseSsl,
};
