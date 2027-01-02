const express = require('express');
const { z } = require('zod');
const { env } = require('../../config/env');
const { pool, withTransaction } = require('../../db/pool');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess } = require('../../utils/response');
const { badRequest, conflict, notFound } = require('../../utils/errors');

const router = express.Router();

const TOKENS_PER_COIN = env.TOKENS_PER_COIN || 100;

const REDEEM_OPTIONS = {
  question_credit: { tokens: 100, label: '1 Extra AI Question Credit' },
  kundli_credit: { tokens: 200, label: '1 Extra Kundli Credit' },
};

function tokensToCoins(tokens) {
  return Number((Number(tokens || 0) / TOKENS_PER_COIN).toFixed(2));
}

async function creditTokensInTx(client, { userId, tokens, reason, referenceId = null }) {
  const amt = Math.floor(Number(tokens || 0));
  if (amt <= 0) return null;

  const upd = await client.query(
    `UPDATE users
     SET token_balance = token_balance + $2
     WHERE id = $1
     RETURNING token_balance`,
    [userId, amt]
  );
  if (!upd.rows[0]) throw notFound('USER_NOT_FOUND', 'User not found.');
  const balanceAfter = Number(upd.rows[0].token_balance);
  const coins = tokensToCoins(amt);

  const txRes = await client.query(
    `INSERT INTO token_wallet_transactions (user_id, type, tokens, coins, reason, reference_id, balance_after)
     VALUES ($1, 'credit', $2, $3, $4, $5, $6)
     RETURNING *`,
    [userId, amt, coins, reason, referenceId, balanceAfter]
  );
  return { balanceAfter, coinsAfter: tokensToCoins(balanceAfter), transaction: txRes.rows[0] };
}

async function debitTokensInTx(client, { userId, tokens, reason, referenceId = null }) {
  const amt = Math.floor(Number(tokens || 0));
  if (amt <= 0) throw badRequest('INVALID_TOKENS', 'Tokens must be greater than zero.');

  const upd = await client.query(
    `UPDATE users
     SET token_balance = token_balance - $2
     WHERE id = $1 AND token_balance >= $2
     RETURNING token_balance`,
    [userId, amt]
  );
  if (!upd.rows[0]) {
    throw conflict('INSUFFICIENT_TOKENS', 'Not enough tokens in your virtual wallet.');
  }
  const balanceAfter = Number(upd.rows[0].token_balance);
  const coins = tokensToCoins(amt);

  const txRes = await client.query(
    `INSERT INTO token_wallet_transactions (user_id, type, tokens, coins, reason, reference_id, balance_after)
     VALUES ($1, 'debit', $2, $3, $4, $5, $6)
     RETURNING *`,
    [userId, amt, coins, reason, referenceId, balanceAfter]
  );
  return { balanceAfter, coinsAfter: tokensToCoins(balanceAfter), transaction: txRes.rows[0] };
}

router.get('/wallet/tokens', requireAuth, async (req, res, next) => {
  try {
    const [userRes, txRes] = await Promise.all([
      pool.query(
        'SELECT token_balance, paid_question_credits, paid_kundli_credits FROM users WHERE id = $1 LIMIT 1',
        [req.user.id]
      ),
      pool.query(
        `SELECT id, type, tokens, coins, reason, reference_id, balance_after, created_at
         FROM token_wallet_transactions
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 100`,
        [req.user.id]
      ),
    ]);
    const userRow = userRes.rows[0];
    if (!userRow) throw notFound('USER_NOT_FOUND', 'User not found.');
    const tokenBalance = Number(userRow.token_balance || 0);

    return sendSuccess(res, {
      tokenBalance,
      coinBalance: tokensToCoins(tokenBalance),
      tokensPerCoin: TOKENS_PER_COIN,
      conversionRule: `${TOKENS_PER_COIN} Tokens = 1 Coin`,
      paidQuestionCredits: Number(userRow.paid_question_credits || 0),
      paidKundliCredits: Number(userRow.paid_kundli_credits || 0),
      redeemOptions: REDEEM_OPTIONS,
      note: 'Virtual tokens and coins are platform loyalty credits and are separate from real INR currency.',
      transactions: txRes.rows.map((t) => ({
        id: t.id,
        type: t.type,
        tokens: Number(t.tokens),
        coins: Number(t.coins),
        reason: t.reason,
        referenceId: t.reference_id,
        balanceAfter: Number(t.balance_after),
        coinsAfter: tokensToCoins(t.balance_after),
        createdAt: t.created_at,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

const redeemSchema = z.object({
  target: z.enum(['question_credit', 'kundli_credit']),
});

router.post(
  '/wallet/tokens/redeem',
  requireAuth,
  validate({ body: redeemSchema }),
  async (req, res, next) => {
    try {
      const option = REDEEM_OPTIONS[req.body.target];
      const result = await withTransaction(async (client) => {
        const debit = await debitTokensInTx(client, {
          userId: req.user.id,
          tokens: option.tokens,
          reason: `Redeemed for ${option.label}`,
          referenceId: req.body.target,
        });

        const col =
          req.body.target === 'question_credit' ? 'paid_question_credits' : 'paid_kundli_credits';
        const credRes = await client.query(
          `UPDATE users SET ${col} = ${col} + 1 WHERE id = $1
           RETURNING paid_question_credits, paid_kundli_credits`,
          [req.user.id]
        );

        return {
          target: req.body.target,
          tokensDeducted: option.tokens,
          coinsDeducted: tokensToCoins(option.tokens),
          tokenBalance: debit.balanceAfter,
          coinBalance: debit.coinsAfter,
          paidQuestionCredits: Number(credRes.rows[0].paid_question_credits),
          paidKundliCredits: Number(credRes.rows[0].paid_kundli_credits),
        };
      });

      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = {
  router,
  TOKENS_PER_COIN,
  tokensToCoins,
  creditTokensInTx,
  debitTokensInTx,
};
