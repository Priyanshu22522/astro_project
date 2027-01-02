const express = require('express');
const { z } = require('zod');
const { withTransaction } = require('../../db/pool');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess } = require('../../utils/response');
const { badRequest, notFound, unauthorized } = require('../../utils/errors');
const razorpay = require('../../integrations/razorpay');
const { fulfilOrderInTx, restoreOrderStockAndWallet } = require('../orders/orders.service');
const { creditTokensInTx } = require('../wallet/tokens.routes');
const { createNotification } = require('../notifications/notifications.routes');

const verifySchema = z.object({
  razorpay_order_id: z.string().min(5),
  razorpay_payment_id: z.string().min(5),
  razorpay_signature: z.string().min(10),
});

const paymentsRouter = express.Router();

paymentsRouter.post(
  '/payments/verify',
  requireAuth,
  validate({ body: verifySchema }),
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
        const payRes = await client.query(
          `SELECT p.*, o.user_id
           FROM payments p
           JOIN orders o ON o.id = p.order_id
           WHERE p.provider_order_id = $1 AND o.user_id = $2
           LIMIT 1`,
          [razorpay_order_id, req.user.id]
        );
        const payment = payRes.rows[0];
        if (!payment) {
          throw notFound('PAYMENT_NOT_FOUND', 'Matching payment order not found.');
        }

        return fulfilOrderInTx(client, payment.order_id, {
          providerPaymentId: razorpay_payment_id,
          amountPaise: payment.amount_paise,
        });
      });

      return sendSuccess(res, result);
    } catch (err) {
      return next(err);
    }
  }
);

// Raw-body webhook handler — must be mounted BEFORE express.json() in app.js
async function razorpayWebhookHandler(req, res, next) {
  try {
    const signature = req.get('x-razorpay-signature') || '';
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));

    if (!razorpay.validWebhookSignature(rawBody, signature)) {
      return next(unauthorized('INVALID_WEBHOOK_SIGNATURE', 'Invalid Razorpay webhook signature.'));
    }

    const event = JSON.parse(rawBody.toString('utf8'));
    const eventId = req.get('x-razorpay-event-id') || event.id || `${event.event}:${event.payload?.payment?.entity?.id || Date.now()}`;
    const eventType = event.event;

    const outcome = await withTransaction(async (client) => {
      // Idempotency: record webhook event ID in same transaction
      const insertEvent = await client.query(
        `INSERT INTO webhook_events (event_id, type, payload)
         VALUES ($1, $2, $3::jsonb)
         ON CONFLICT (event_id) DO NOTHING
         RETURNING event_id`,
        [eventId, eventType, JSON.stringify(event)]
      );
      if (!insertEvent.rows[0]) {
        return { duplicate: true, eventId };
      }

      const entity = event.payload?.payment?.entity;
      if (eventType === 'payment.captured' && entity?.order_id) {
        const payRes = await client.query(
          'SELECT * FROM payments WHERE provider_order_id = $1 LIMIT 1',
          [entity.order_id]
        );
        if (payRes.rows[0]) {
          await client.query(
            `UPDATE payments SET payment_method = COALESCE($2, payment_method) WHERE id = $1`,
            [payRes.rows[0].id, entity.method || null]
          );
          await fulfilOrderInTx(client, payRes.rows[0].order_id, {
            providerPaymentId: entity.id,
            amountPaise: entity.amount,
          });
        } else {
          // Check credit_purchases (₹20 extra questions / ₹49 extra Kundlis)
          const credRes = await client.query(
            'SELECT * FROM credit_purchases WHERE provider_order_id = $1 LIMIT 1 FOR UPDATE',
            [entity.order_id]
          );
          const cp = credRes.rows[0];
          if (cp && cp.status !== 'captured') {
            await client.query(
              `UPDATE credit_purchases
               SET status = 'captured',
                   provider_payment_id = COALESCE(provider_payment_id, $2),
                   payment_method = COALESCE($3, payment_method)
               WHERE id = $1`,
              [cp.id, entity.id, entity.method || null]
            );
            const col = cp.kind === 'question' ? 'paid_question_credits' : 'paid_kundli_credits';
            await client.query(
              `UPDATE users SET ${col} = ${col} + $2 WHERE id = $1`,
              [cp.user_id, cp.quantity]
            );
            const bonusTokens = Math.floor(Number(cp.amount_paise) / 100);
            if (bonusTokens > 0) {
              await creditTokensInTx(client, {
                userId: cp.user_id,
                tokens: bonusTokens,
                reason: `Reward for purchasing ${cp.quantity} ${cp.kind} credit(s)`,
                referenceId: cp.id,
              });
            }
            await createNotification(client, {
              userId: cp.user_id,
              type: 'payment',
              title: cp.kind === 'question' ? 'Question credit unlocked' : 'Kundli credit unlocked',
              message: `Payment confirmed for ${cp.quantity} ${cp.kind} credit(s).${bonusTokens > 0 ? ` +${bonusTokens} bonus tokens added.` : ''}`,
              link: '/account/chat',
            });
          }
        }
      } else if (eventType === 'payment.failed' && entity?.order_id) {
        await client.query(
          `UPDATE payments
           SET status = 'failed',
               provider_payment_id = COALESCE(provider_payment_id, $2),
               failure_reason = COALESCE($3, failure_reason)
           WHERE provider_order_id = $1 AND status = 'created'`,
          [entity.order_id, entity.id || null, entity.error_description || null]
        );
        await client.query(
          `UPDATE credit_purchases
           SET status = 'failed',
               provider_payment_id = COALESCE(provider_payment_id, $2),
               failure_reason = COALESCE($3, failure_reason)
           WHERE provider_order_id = $1 AND status = 'created'`,
          [entity.order_id, entity.id || null, entity.error_description || null]
        );
      } else if (eventType === 'refund.processed' && entity?.order_id) {
        const payRes = await client.query(
          'SELECT order_id FROM payments WHERE provider_order_id = $1 LIMIT 1',
          [entity.order_id]
        );
        if (payRes.rows[0]) {
          const orderRes = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [
            payRes.rows[0].order_id,
          ]);
          if (orderRes.rows[0] && orderRes.rows[0].status !== 'refunded') {
            await restoreOrderStockAndWallet(client, orderRes.rows[0]);
            await client.query(`UPDATE orders SET status = 'refunded' WHERE id = $1`, [
              orderRes.rows[0].id,
            ]);
            await client.query(`UPDATE payments SET status = 'refunded' WHERE order_id = $1`, [
              orderRes.rows[0].id,
            ]);
          }
        }
      }

      return { duplicate: false, eventId, eventType };
    });

    return sendSuccess(res, outcome);
  } catch (err) {
    return next(err);
  }
}

module.exports = { paymentsRouter, razorpayWebhookHandler };
