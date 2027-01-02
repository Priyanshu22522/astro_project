const express = require('express');
const { z } = require('zod');
const { env } = require('../../config/env');
const { pool, withTransaction } = require('../../db/pool');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess, sendCreated } = require('../../utils/response');
const { badRequest, notFound } = require('../../utils/errors');
const razorpay = require('../../integrations/razorpay');
const { creditTokensInTx } = require('../wallet/tokens.routes');
const { createNotification } = require('../notifications/notifications.routes');

const router = express.Router();

const createCreditOrderSchema = z.object({
  kind: z.enum(['question', 'kundli']),
  quantity: z.coerce.number().int().min(1).max(20).optional().default(1),
});

const verifyCreditOrderSchema = z.object({
  razorpay_order_id: z.string().min(5),
  razorpay_payment_id: z.string().min(5),
  razorpay_signature: z.string().min(10),
});

router.post(
  '/credits/order',
  requireAuth,
  validate({ body: createCreditOrderSchema }),
  async (req, res, next) => {
    try {
      const { kind, quantity } = req.body;
      const unitPaise =
        kind === 'question' ? env.EXTRA_QUESTION_PRICE_PAISE : env.EXTRA_KUNDLI_PRICE_PAISE;
      const amountPaise = unitPaise * quantity;

      const providerOrder = await razorpay.createProviderOrder({
        amountPaise,
        receipt: `cred_${kind}_${Date.now()}`,
        notes: { kind, quantity: String(quantity), userId: req.user.id },
      });

      const { rows } = await pool.query(
        `INSERT INTO credit_purchases (user_id, kind, quantity, amount_paise, provider_order_id, status)
         VALUES ($1, $2, $3, $4, $5, 'created')
         RETURNING id, kind, quantity, amount_paise, provider_order_id, status, created_at`,
        [req.user.id, kind, quantity, amountPaise, providerOrder.providerOrderId]
      );

      return sendCreated(res, {
        purchase: rows[0],
        payment: {
          provider_order_id: providerOrder.providerOrderId,
          amount_paise: amountPaise,
          currency: 'INR',
          mode: providerOrder.mode,
          keyId: env.RAZORPAY_KEY_ID || null,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/credits/verify',
  requireAuth,
  validate({ body: verifyCreditOrderSchema }),
  async (req, res, next) => {
    try {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
      const valid = razorpay.validCheckoutSignature({
        providerOrderId: razorpay_order_id,
        providerPaymentId: razorpay_payment_id,
        signature: razorpay_signature,
      });
      if (!valid) {
        throw badRequest('INVALID_PAYMENT_SIGNATURE', 'Payment signature verification failed.');
      }

      const result = await withTransaction(async (client) => {
        const pRes = await client.query(
          `SELECT * FROM credit_purchases
           WHERE provider_order_id = $1 AND user_id = $2
           LIMIT 1
           FOR UPDATE`,
          [razorpay_order_id, req.user.id]
        );
        const purchase = pRes.rows[0];
        if (!purchase) throw notFound('PURCHASE_NOT_FOUND', 'Matching credit purchase not found.');

        if (purchase.status === 'captured') {
          const u = await client.query(
            'SELECT paid_question_credits, paid_kundli_credits, token_balance FROM users WHERE id = $1',
            [req.user.id]
          );
          return {
            alreadyCaptured: true,
            purchase,
            paidQuestionCredits: Number(u.rows[0].paid_question_credits),
            paidKundliCredits: Number(u.rows[0].paid_kundli_credits),
            tokenBalance: Number(u.rows[0].token_balance),
          };
        }

        const updatedPurchase = await client.query(
          `UPDATE credit_purchases
           SET status = 'captured', provider_payment_id = $2
           WHERE id = $1
           RETURNING *`,
          [purchase.id, razorpay_payment_id]
        );

        const col =
          purchase.kind === 'question' ? 'paid_question_credits' : 'paid_kundli_credits';
        const userUpd = await client.query(
          `UPDATE users SET ${col} = ${col} + $2 WHERE id = $1
           RETURNING paid_question_credits, paid_kundli_credits, token_balance`,
          [req.user.id, purchase.quantity]
        );

        // Award bonus virtual tokens: 1 token per ₹1 spent (100 tokens = 1 coin)
        const bonusTokens = Math.floor(Number(purchase.amount_paise) / 100);
        let tokenAward = null;
        if (bonusTokens > 0) {
          tokenAward = await creditTokensInTx(client, {
            userId: req.user.id,
            tokens: bonusTokens,
            reason: `Reward for purchasing ${purchase.quantity} ${purchase.kind} credit(s)`,
            referenceId: purchase.id,
          });
        }

        await createNotification(client, {
          userId: req.user.id,
          type: 'payment',
          title: purchase.kind === 'question' ? 'Question credit unlocked' : 'Kundli credit unlocked',
          message: `Your payment of ₹${(Number(purchase.amount_paise) / 100).toFixed(0)} was verified.${bonusTokens > 0 ? ` +${bonusTokens} bonus tokens credited.` : ''}`,
          link: '/account/chat',
        });

        return {
          alreadyCaptured: false,
          purchase: updatedPurchase.rows[0],
          paidQuestionCredits: Number(userUpd.rows[0].paid_question_credits),
          paidKundliCredits: Number(userUpd.rows[0].paid_kundli_credits),
          tokenBalance: tokenAward?.balanceAfter ?? Number(userUpd.rows[0].token_balance),
          tokensAwarded: bonusTokens,
        };
      });

      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/credits/history', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, kind, quantity, amount_paise, provider_order_id, provider_payment_id, status, created_at
       FROM credit_purchases
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    return sendSuccess(res, { purchases: rows });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
