const express = require('express');
const { z } = require('zod');
const { withTransaction } = require('../../db/pool');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess } = require('../../utils/response');
const { badRequest, notFound, unauthorized } = require('../../utils/errors');
const razorpay = require('../../integrations/razorpay');
const { fulfilOrderInTx, restoreOrderStockAndWallet } = require('../orders/orders.service');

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
          await fulfilOrderInTx(client, payRes.rows[0].order_id, {
            providerPaymentId: entity.id,
            amountPaise: entity.amount,
          });
        }
      } else if (eventType === 'payment.failed' && entity?.order_id) {
        await client.query(
          `UPDATE payments SET status = 'failed', provider_payment_id = COALESCE(provider_payment_id, $2)
           WHERE provider_order_id = $1 AND status = 'created'`,
          [entity.order_id, entity.id || null]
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
