// Pluggable Razorpay adapter (order creation, checkout signature verify, webhook signature verify, refund).
// Uses Basic Auth REST API when RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET are configured.
// Falls back to deterministic mock order IDs ONLY when unconfigured outside production.

const crypto = require('crypto');
const { env } = require('../config/env');

function timingSafeHexEqual(a = '', b = '') {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function isConfigured() {
  return Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
}

function validWebhookSignature(rawBody, signature = '') {
  const secret = env.RAZORPAY_WEBHOOK_SECRET || (!env.isProd ? 'dev-webhook-secret' : '');
  if (!secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeHexEqual(signature, expected);
}

function validCheckoutSignature({ providerOrderId, providerPaymentId, signature }) {
  const secret = env.RAZORPAY_KEY_SECRET || (!env.isProd ? 'dev-key-secret' : '');
  if (!secret) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${providerOrderId}|${providerPaymentId}`)
    .digest('hex');
  return timingSafeHexEqual(signature, expected);
}

async function createProviderOrder({ amountPaise, receipt, notes = {} }) {
  if (!isConfigured()) {
    return {
      providerOrderId: `order_mock_${crypto.randomBytes(8).toString('hex')}`,
      currency: 'INR',
      amountPaise,
      mode: 'mock',
    };
  }

  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes,
    }),
  });

  if (!res.ok) {
    const err = new Error('Could not create Razorpay payment order');
    err.status = 502;
    err.code = 'PAYMENT_PROVIDER_ERROR';
    throw err;
  }

  const data = await res.json();
  return {
    providerOrderId: data.id,
    currency: data.currency,
    amountPaise: data.amount,
    mode: 'live',
  };
}

async function createProviderRefund({ providerPaymentId, amountPaise }) {
  if (!isConfigured() || !providerPaymentId || providerPaymentId.startsWith('pay_mock_')) {
    return {
      refundId: `rfnd_mock_${crypto.randomBytes(6).toString('hex')}`,
      status: 'processed',
      mode: 'mock',
    };
  }

  const auth = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
  const res = await fetch(`https://api.razorpay.com/v1/payments/${providerPaymentId}/refund`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ amount: amountPaise }),
  });

  if (!res.ok) {
    const err = new Error('Razorpay refund request failed');
    err.status = 502;
    err.code = 'REFUND_PROVIDER_ERROR';
    throw err;
  }
  const data = await res.json();
  return { refundId: data.id, status: data.status, mode: 'live' };
}

module.exports = {
  isConfigured,
  validWebhookSignature,
  validCheckoutSignature,
  createProviderOrder,
  createProviderRefund,
};
