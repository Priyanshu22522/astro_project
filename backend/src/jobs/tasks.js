const { pool, withTransaction } = require('../db/pool');
const { restoreOrderStockAndWallet, getSetting, DEFAULT_REFERRAL } = require('../modules/orders/orders.service');

// 1. Expire unpaid pending orders and restore reserved stock & wallet credits (every 5 min)
async function expireUnpaidOrders() {
  const { rows: expiredOrders } = await pool.query(
    `SELECT id FROM orders WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at <= now() LIMIT 50`
  );
  let count = 0;
  for (const row of expiredOrders) {
    await withTransaction(async (client) => {
      const res = await client.query(
        `SELECT * FROM orders WHERE id = $1 AND status = 'pending' FOR UPDATE SKIP LOCKED`,
        [row.id]
      );
      if (!res.rows[0]) return;
      await restoreOrderStockAndWallet(client, res.rows[0]);
      await client.query(`UPDATE orders SET status = 'expired' WHERE id = $1`, [row.id]);
      count += 1;
    });
  }
  return { expiredOrders: count };
}

// 2. Release mature pending referral rewards into wallet credits (hourly)
async function releaseReferralRewards() {
  const refCfg = await getSetting(pool, 'referral', DEFAULT_REFERRAL);
  const expiryMonths = Number(refCfg.expiry_months || 12);

  const { rows: due } = await pool.query(
    `SELECT id FROM referral_rewards
     WHERE status = 'pending' AND release_at IS NOT NULL AND release_at <= now()
     LIMIT 100`
  );

  let credited = 0;
  for (const row of due) {
    await withTransaction(async (client) => {
      const res = await client.query(
        `SELECT * FROM referral_rewards WHERE id = $1 AND status = 'pending' FOR UPDATE SKIP LOCKED`,
        [row.id]
      );
      const reward = res.rows[0];
      if (!reward) return;

      const creditRes = await client.query(
        `INSERT INTO wallet_credits (user_id, reward_id, amount_paise, remaining_paise, expires_at)
         VALUES ($1, $2, $3, $3, now() + ($4 || ' months')::interval)
         ON CONFLICT (reward_id) DO NOTHING
         RETURNING id`,
        [reward.referrer_id, reward.id, reward.amount_paise, String(expiryMonths)]
      );

      if (creditRes.rows[0]) {
        await client.query(
          `INSERT INTO wallet_transactions (user_id, credit_id, order_id, type, amount_paise)
           VALUES ($1, $2, $3, 'earn', $4)`,
          [reward.referrer_id, creditRes.rows[0].id, reward.order_id, reward.amount_paise]
        );
      }

      await client.query(`UPDATE referral_rewards SET status = 'credited' WHERE id = $1`, [reward.id]);
      credited += 1;
    });
  }
  return { creditedRewards: credited };
}

// 3. Expire overdue wallet credits (daily)
async function expireWalletCredits() {
  const { rows: due } = await pool.query(
    `SELECT id FROM wallet_credits WHERE remaining_paise > 0 AND expires_at <= now() LIMIT 100`
  );
  let expired = 0;
  for (const row of due) {
    await withTransaction(async (client) => {
      const res = await client.query(
        `SELECT * FROM wallet_credits WHERE id = $1 AND remaining_paise > 0 FOR UPDATE SKIP LOCKED`,
        [row.id]
      );
      const credit = res.rows[0];
      if (!credit) return;
      await client.query(`UPDATE wallet_credits SET remaining_paise = 0 WHERE id = $1`, [credit.id]);
      await client.query(
        `INSERT INTO wallet_transactions (user_id, credit_id, type, amount_paise)
         VALUES ($1, $2, 'expire', $3)`,
        [credit.user_id, credit.id, credit.remaining_paise]
      );
      expired += 1;
    });
  }
  return { expiredCredits: expired };
}

// 4. Mark ended subscriptions expired & ended bookings completed (hourly)
async function expireSubscriptionsAndBookings() {
  const [subRes, bookRes] = await Promise.all([
    pool.query(`UPDATE subscriptions SET status = 'expired' WHERE status = 'active' AND ends_at <= now()`),
    pool.query(`UPDATE bookings SET status = 'completed' WHERE status = 'confirmed' AND ends_at <= now()`),
  ]);
  return { expiredSubscriptions: subRes.rowCount, completedBookings: bookRes.rowCount };
}

// 5. Find subscriptions expiring in 7 days or 1 day (daily — ready for notification adapter)
async function findRenewalReminders() {
  const { rows } = await pool.query(
    `SELECT s.id, s.user_id, s.ends_at
     FROM subscriptions s
     WHERE s.status = 'active'
       AND (
         s.ends_at::date = (now() + interval '7 days')::date
         OR s.ends_at::date = (now() + interval '1 day')::date
       )`
  );
  return { remindersDue: rows.length };
}

// 6. Clean up old OTPs and revoked/expired refresh tokens (daily)
async function cleanupOldOtpsAndTokens() {
  const [otpRes, tokRes] = await Promise.all([
    pool.query(`DELETE FROM otps WHERE expires_at < now() - interval '1 day' OR consumed_at < now() - interval '1 day'`),
    pool.query(`DELETE FROM refresh_tokens WHERE expires_at < now() - interval '7 days' OR revoked_at < now() - interval '7 days'`),
  ]);
  return { deletedOtps: otpRes.rowCount, deletedTokens: tokRes.rowCount };
}

async function runAllJobsOnce() {
  return {
    expireUnpaidOrders: await expireUnpaidOrders(),
    releaseReferralRewards: await releaseReferralRewards(),
    expireWalletCredits: await expireWalletCredits(),
    expireSubscriptionsAndBookings: await expireSubscriptionsAndBookings(),
    findRenewalReminders: await findRenewalReminders(),
    cleanupOldOtpsAndTokens: await cleanupOldOtpsAndTokens(),
  };
}

module.exports = {
  expireUnpaidOrders,
  releaseReferralRewards,
  expireWalletCredits,
  expireSubscriptionsAndBookings,
  findRenewalReminders,
  cleanupOldOtpsAndTokens,
  runAllJobsOnce,
};
