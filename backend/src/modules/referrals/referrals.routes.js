const express = require('express');
const { pool } = require('../../db/pool');
const { requireAuth } = require('../../middleware/auth');
const { sendSuccess } = require('../../utils/response');
const { maskContact } = require('../../utils/money');
const { getWalletBalance, getSetting, DEFAULT_REFERRAL } = require('../orders/orders.service');

const router = express.Router();

router.get('/referrals/me', requireAuth, async (req, res, next) => {
  try {
    const [userRes, referredRes, rewardsRes, settings] = await Promise.all([
      pool.query('SELECT referral_code FROM users WHERE id = $1', [req.user.id]),
      pool.query(
        'SELECT id, name, phone, email, created_at FROM users WHERE referred_by = $1 ORDER BY created_at DESC LIMIT 50',
        [req.user.id]
      ),
      pool.query(
        'SELECT id, order_id, percent, amount_paise, status, release_at, created_at FROM referral_rewards WHERE referrer_id = $1 ORDER BY created_at DESC',
        [req.user.id]
      ),
      getSetting(pool, 'referral', DEFAULT_REFERRAL),
    ]);

    const code = userRes.rows[0]?.referral_code || '';
    return sendSuccess(res, {
      referralCode: code,
      referralLink: `/register?ref=${code}`,
      rules: settings,
      referredUsers: referredRes.rows.map((u) => ({
        id: u.id,
        label: maskContact(u),
        joinedAt: u.created_at,
      })),
      rewards: rewardsRes.rows.map((r) => ({
        id: r.id,
        orderId: r.order_id,
        percent: Number(r.percent),
        amountPaise: r.amount_paise,
        status: r.status,
        releaseAt: r.release_at,
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/wallet', requireAuth, async (req, res, next) => {
  try {
    const [balancePaise, creditsRes, txRes] = await Promise.all([
      getWalletBalance(pool, req.user.id),
      pool.query(
        `SELECT id, reward_id, amount_paise, remaining_paise, expires_at, created_at
         FROM wallet_credits
         WHERE user_id = $1
         ORDER BY expires_at ASC`,
        [req.user.id]
      ),
      pool.query(
        `SELECT id, credit_id, order_id, type, amount_paise, created_at
         FROM wallet_transactions
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 100`,
        [req.user.id]
      ),
    ]);

    return sendSuccess(res, {
      balancePaise,
      credits: creditsRes.rows,
      transactions: txRes.rows,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
