const pino = require('pino');
const { pool } = require('./db/pool');
const tasks = require('./jobs/tasks');

const logger = pino({ level: process.env.LOG_LEVEL || 'info' });
const runOnce = process.argv.includes('--once');

async function withAdvisoryLock(lockKey, name, fn) {
  const client = await pool.connect();
  try {
    const lockRes = await client.query('SELECT pg_try_advisory_lock($1) AS locked', [lockKey]);
    if (!lockRes.rows[0]?.locked) return;
    const result = await fn();
    logger.info({ job: name, result }, 'Background job completed');
  } catch (err) {
    logger.error({ job: name, err: err.message }, 'Background job failed');
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [lockKey]).catch(() => {});
    client.release();
  }
}

async function main() {
  if (runOnce) {
    const summary = await tasks.runAllJobsOnce();
    logger.info({ summary }, 'Single job pass complete');
    await pool.end();
    return;
  }

  logger.info('Nakshatra Aura background worker started');

  // Initial pass
  await withAdvisoryLock(1001, 'expireUnpaidOrders', tasks.expireUnpaidOrders);
  await withAdvisoryLock(1002, 'releaseReferralRewards', tasks.releaseReferralRewards);

  const timers = [
    setInterval(() => withAdvisoryLock(1001, 'expireUnpaidOrders', tasks.expireUnpaidOrders), 5 * 60_000),
    setInterval(() => withAdvisoryLock(1002, 'releaseReferralRewards', tasks.releaseReferralRewards), 60 * 60_000),
    setInterval(() => withAdvisoryLock(1003, 'expireSubscriptionsAndBookings', tasks.expireSubscriptionsAndBookings), 60 * 60_000),
    setInterval(() => withAdvisoryLock(1004, 'expireWalletCredits', tasks.expireWalletCredits), 24 * 60 * 60_000),
    setInterval(() => withAdvisoryLock(1005, 'findRenewalReminders', tasks.findRenewalReminders), 24 * 60 * 60_000),
    setInterval(() => withAdvisoryLock(1006, 'cleanupOldOtpsAndTokens', tasks.cleanupOldOtpsAndTokens), 24 * 60 * 60_000),
  ];

  const shutdown = async () => {
    logger.info('Stopping background worker...');
    timers.forEach(clearInterval);
    await pool.end();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  logger.error({ err: err.message }, 'Worker fatal error');
  process.exit(1);
});
