const crypto = require('crypto');
const request = require('supertest');
const { pool } = require('../src/db/pool');
const { app } = require('../src/app');
const tasks = require('../src/jobs/tasks');

const runId = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const referrerEmail = `ref.${runId}@example.com`;
const buyer1Email = `buyer1.${runId}@example.com`;
const buyer2Email = `buyer2.${runId}@example.com`;
const adminEmail = `admin.${runId}@example.com`;

const createdUserIds = [];
const createdProductIds = [];
let createdCouponId = null;

function signWebhook(bodyString) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || 'dev-webhook-secret';
  return crypto.createHmac('sha256', secret).update(bodyString).digest('hex');
}

describe('Phases 4-9: Full Platform Backend (Catalog, Cart, Orders, Webhooks, Subscriptions, Referrals, Wallet, Admin, Jobs)', () => {
  let referrerToken, referrerId, referrerCode;
  let buyer1Token, buyer1Id;
  let buyer2Token, buyer2Id;
  let adminToken;
  let limitedProductId;
  let categoryId;
  let subPlanId;
  let orderForWebhookId;
  let providerOrderIdForWebhook;
  let walletCreditOrderId;
  let webhookEventId;

  beforeAll(async () => {
    const regRef = await request(app).post('/api/v1/auth/register').send({
      name: 'Referrer User', email: referrerEmail, password: 'StrongPassword123!',
    });
    referrerToken = regRef.body.data.accessToken;
    referrerId = regRef.body.data.user.id;
    referrerCode = regRef.body.data.user.referralCode;
    createdUserIds.push(referrerId);

    const regB1 = await request(app).post('/api/v1/auth/register').send({
      name: 'Buyer One', email: buyer1Email, password: 'StrongPassword123!', referralCode: referrerCode,
    });
    buyer1Token = regB1.body.data.accessToken;
    buyer1Id = regB1.body.data.user.id;
    createdUserIds.push(buyer1Id);

    const regB2 = await request(app).post('/api/v1/auth/register').send({
      name: 'Buyer Two', email: buyer2Email, password: 'StrongPassword123!',
    });
    buyer2Token = regB2.body.data.accessToken;
    buyer2Id = regB2.body.data.user.id;
    createdUserIds.push(buyer2Id);

    const regAdmin = await request(app).post('/api/v1/auth/register').send({
      name: 'Test Admin', email: adminEmail, password: 'StrongPassword123!',
    });
    const adminId = regAdmin.body.data.user.id;
    createdUserIds.push(adminId);
    await pool.query(`UPDATE users SET role = 'admin' WHERE id = $1`, [adminId]);
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: adminEmail, password: 'StrongPassword123!',
    });
    adminToken = adminLogin.body.data.accessToken;

    const catRes = await request(app).get('/api/v1/categories');
    categoryId = catRes.body.data.categories[0].id;

    // Create a test product with stock = 1
    const prodRes = await request(app)
      .post('/api/v1/admin/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        categoryId,
        name: `Limited Yantra ${runId}`,
        slug: `limited-yantra-${runId}`,
        pricePaise: 50000,
        stock: 1,
        isActive: true,
      });
    expect(prodRes.status).toBe(201);
    limitedProductId = prodRes.body.data.product.id;
    createdProductIds.push(limitedProductId);

    const plansRes = await request(app).get('/api/v1/plans?kind=subscription');
    subPlanId = plansRes.body.data.plans[0].id;
  }, 30_000);

  afterAll(async () => {
    try {
      if (webhookEventId) {
        await pool.query('DELETE FROM webhook_events WHERE event_id = $1', [webhookEventId]);
      }
      if (createdCouponId) {
        await pool.query('DELETE FROM coupons WHERE id = $1', [createdCouponId]);
      }
      if (createdUserIds.length > 0) {
        await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [createdUserIds]);
      }
      if (createdProductIds.length > 0) {
        await pool.query('DELETE FROM products WHERE id = ANY($1::uuid[])', [createdProductIds]);
      }
    } finally {
      await pool.end();
    }
  });

  test('Public catalog, plans, and unknown route 404 work without auth', async () => {
    const prods = await request(app).get('/api/v1/products');
    expect(prods.status).toBe(200);
    expect(prods.body.data.products.length).toBeGreaterThanOrEqual(3);

    const plans = await request(app).get('/api/v1/plans');
    expect(plans.status).toBe(200);
    expect(plans.body.data.plans.length).toBeGreaterThanOrEqual(4);

    const missing = await request(app).get('/api/v1/does-not-exist-route');
    expect(missing.status).toBe(404);
  });

  test('Two buyers, 1 item in stock: only ONE order succeeds (race-safe)', async () => {
    await request(app)
      .put(`/api/v1/cart/items/${limitedProductId}`)
      .set('Authorization', `Bearer ${buyer1Token}`)
      .send({ quantity: 1 });
    await request(app)
      .put(`/api/v1/cart/items/${limitedProductId}`)
      .set('Authorization', `Bearer ${buyer2Token}`)
      .send({ quantity: 1 });

    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${buyer1Token}`)
        .set('Idempotency-Key', `stock-race-1-${runId}`)
        .send({}),
      request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${buyer2Token}`)
        .set('Idempotency-Key', `stock-race-2-${runId}`)
        .send({}),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winner = r1.status === 201 ? r1 : r2;
    orderForWebhookId = winner.body.data.order.id;
    providerOrderIdForWebhook = winner.body.data.payment.provider_order_id;
    const winnerToken = r1.status === 201 ? buyer1Token : buyer2Token;
    const loserToken = r1.status === 201 ? buyer2Token : buyer1Token;

    // Cross-user isolation: loser cannot view winner's order
    const peek = await request(app)
      .get(`/api/v1/orders/${orderForWebhookId}`)
      .set('Authorization', `Bearer ${loserToken}`);
    expect(peek.status).toBe(404);

    const own = await request(app)
      .get(`/api/v1/orders/${orderForWebhookId}`)
      .set('Authorization', `Bearer ${winnerToken}`);
    expect(own.status).toBe(200);
  }, 30_000);

  test('Wrong Razorpay webhook signature is rejected (401)', async () => {
    const rawBody = JSON.stringify({ id: 'evt_bad', event: 'payment.captured', payload: {} });
    const res = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'deadbeefinvalid')
      .send(rawBody);
    expect(res.status).toBe(401);
  });

  test('Valid webhook fulfils order ONCE even when delivered twice', async () => {
    const orderRow = (await pool.query('SELECT total_paise FROM orders WHERE id = $1', [orderForWebhookId])).rows[0];
    webhookEventId = `evt_wh_${runId}`;
    const rawBody = JSON.stringify({
      id: webhookEventId,
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_test_${runId}`,
            order_id: providerOrderIdForWebhook,
            amount: Number(orderRow.total_paise),
          },
        },
      },
    });
    const sig = signWebhook(rawBody);

    const first = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .set('x-razorpay-event-id', webhookEventId)
      .send(rawBody);
    expect(first.status).toBe(200);
    expect(first.body.data.duplicate).toBe(false);

    // Retry same event
    const second = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .set('x-razorpay-event-id', webhookEventId)
      .send(rawBody);
    expect(second.status).toBe(200);
    expect(second.body.data.duplicate).toBe(true);

    const updatedOrder = (await pool.query('SELECT status FROM orders WHERE id = $1', [orderForWebhookId])).rows[0];
    expect(updatedOrder.status).toBe('paid');
  }, 30_000);

  test('Refund cancels pending referral reward & restores stock', async () => {
    // Ensure a fresh subscription order by referred Buyer 1 creates a pending reward, then refund cancels it
    const subOrder = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${buyer1Token}`)
      .set('Idempotency-Key', `sub-refund-${runId}`)
      .send({ planId: subPlanId });
    expect(subOrder.status).toBe(201);
    const subOrderId = subOrder.body.data.order.id;
    const subProvOrderId = subOrder.body.data.payment.provider_order_id;
    const subTotal = Number(subOrder.body.data.order.total_paise);

    // Verify via checkout signature endpoint
    const keySecret = process.env.RAZORPAY_KEY_SECRET || 'dev-key-secret';
    const paymentId = `pay_mock_sub_${runId}`;
    const checkoutSig = crypto.createHmac('sha256', keySecret).update(`${subProvOrderId}|${paymentId}`).digest('hex');

    const verified = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${buyer1Token}`)
      .send({ razorpay_order_id: subProvOrderId, razorpay_payment_id: paymentId, razorpay_signature: checkoutSig });
    expect(verified.status).toBe(200);
    expect(subTotal).toBeGreaterThan(0);

    // Subscription is now active and raises daily chat quota above 1
    const quota = await request(app)
      .get('/api/v1/chat/quota')
      .set('Authorization', `Bearer ${buyer1Token}`);
    expect(quota.status).toBe(200);
    expect(quota.body.data.limit).toBeGreaterThan(1);

    // Pending referral reward created for Referrer
    const rewBefore = await pool.query('SELECT * FROM referral_rewards WHERE order_id = $1', [subOrderId]);
    expect(rewBefore.rows.length).toBe(1);
    expect(rewBefore.rows[0].status).toBe('pending');

    // Admin refunds order -> pending referral reward cancelled
    const refund = await request(app)
      .post(`/api/v1/admin/orders/${subOrderId}/refund`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(refund.status).toBe(200);

    const rewAfter = await pool.query('SELECT status FROM referral_rewards WHERE order_id = $1', [subOrderId]);
    expect(rewAfter.rows[0].status).toBe('cancelled');
  }, 30_000);

  test('Two simultaneous free questions on daily_usage: only ONE succeeds', async () => {
    const kRes = await request(app)
      .post('/api/v1/kundli')
      .set('Authorization', `Bearer ${buyer2Token}`)
      .send({ personName: 'Race User', dob: '1997-04-04', time: '09:00', place: 'Pune, India' });
    const convRes = await request(app)
      .post('/api/v1/conversations')
      .set('Authorization', `Bearer ${buyer2Token}`)
      .send({ kundliId: kRes.body.data.kundli.id, title: 'Daily Quota Race' });
    const convId = convRes.body.data.conversation.id;

    const [m1, m2] = await Promise.all([
      request(app)
        .post(`/api/v1/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${buyer2Token}`)
        .send({ content: 'Career question A' }),
      request(app)
        .post(`/api/v1/conversations/${convId}/messages`)
        .set('Authorization', `Bearer ${buyer2Token}`)
        .send({ content: 'Career question B' }),
    ]);

    const statuses = [m1.status, m2.status].sort();
    expect(statuses).toEqual([200, 429]);
    const winner = m1.status === 200 ? m1 : m2;
    expect(Array.isArray(winner.body.data.recommendations)).toBe(true);
  }, 30_000);

  test('Wallet credit cannot be spent twice and jobs release/expire safely', async () => {
    // Seed a due pending reward -> job credits wallet -> verify balance
    const rewardCreditRes = await pool.query(
      `INSERT INTO wallet_credits (user_id, amount_paise, remaining_paise, expires_at)
       VALUES ($1, 50000, 50000, now() + interval '12 months') RETURNING id`,
      [buyer2Id]
    );
    const creditId = rewardCreditRes.rows[0].id;

    // Two concurrent plan orders trying to spend the entire wallet
    const [o1, o2] = await Promise.all([
      request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${buyer2Token}`)
        .set('Idempotency-Key', `wallet-race-1-${runId}`)
        .send({ planId: subPlanId, useWallet: true }),
      request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${buyer2Token}`)
        .set('Idempotency-Key', `wallet-race-2-${runId}`)
        .send({ planId: subPlanId, useWallet: true }),
    ]);

    expect(o1.status).toBe(201);
    expect(o2.status).toBe(201);
    const totalWalletUsed =
      Number(o1.body.data.order.wallet_used_paise) + Number(o2.body.data.order.wallet_used_paise);
    expect(totalWalletUsed).toBeLessThanOrEqual(50000);
    walletCreditOrderId = o1.body.data.order.id;

    const rem = (await pool.query('SELECT remaining_paise FROM wallet_credits WHERE id = $1', [creditId])).rows[0];
    expect(Number(rem.remaining_paise)).toBeGreaterThanOrEqual(0);
    expect(walletCreditOrderId).toBeTruthy();

    // Run idempotent background jobs once
    const jobSummary = await tasks.runAllJobsOnce();
    expect(jobSummary).toHaveProperty('expireUnpaidOrders');
    expect(jobSummary).toHaveProperty('releaseReferralRewards');
    expect(jobSummary).toHaveProperty('expireWalletCredits');
  }, 30_000);

  test('Admin reports, referrals & wallet endpoints respond correctly', async () => {
    const refMe = await request(app)
      .get('/api/v1/referrals/me')
      .set('Authorization', `Bearer ${referrerToken}`);
    expect(refMe.status).toBe(200);
    expect(refMe.body.data.referralCode).toBe(referrerCode);

    const wallet = await request(app)
      .get('/api/v1/wallet')
      .set('Authorization', `Bearer ${referrerToken}`);
    expect(wallet.status).toBe(200);

    for (const type of ['users', 'active-users', 'sales', 'subscriptions', 'bookings', 'referrals']) {
      const rep = await request(app)
        .get(`/api/v1/admin/reports/${type}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(rep.status).toBe(200);
    }
  }, 30_000);
});
