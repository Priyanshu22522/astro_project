const { env } = require('../../config/env');
const { pool, withTransaction } = require('../../db/pool');
const { badRequest, conflict, notFound } = require('../../utils/errors');
const {
  calculateCouponDiscount,
  calculatePercentReward,
  computePlanEndDate,
} = require('../../utils/money');
const { parsePagination, buildMeta } = require('../../utils/pagination');
const razorpay = require('../../integrations/razorpay');

const DEFAULT_REFERRAL = {
  welcome_discount_pct: 10,
  first_reward_pct: 10,
  repeat_reward_pct: 5,
  reward_cap_paise: 50000,
  min_redeem_paise: 10000,
  expiry_months: 12,
  return_window_days: 7,
  stack_with_coupons: false,
};

const DEFAULT_SHIPPING = {
  flat_fee_paise: 4900,
  free_above_paise: 99900,
};

async function getSetting(db, key, fallback) {
  const { rows } = await db.query('SELECT value FROM settings WHERE key = $1 LIMIT 1', [key]);
  return rows[0]?.value ?? fallback;
}

async function getWalletBalance(db, userId) {
  const { rows } = await db.query(
    `SELECT COALESCE(sum(remaining_paise), 0)::bigint AS balance
     FROM wallet_credits
     WHERE user_id = $1 AND remaining_paise > 0 AND expires_at > now()`,
    [userId]
  );
  return Number(rows[0].balance || 0);
}

async function evaluateCoupon(db, userId, code, subtotalPaise) {
  if (!code) return { coupon: null, discountPaise: 0 };
  const { rows } = await db.query(
    `SELECT * FROM coupons WHERE code = $1 AND is_active = true LIMIT 1`,
    [code.trim()]
  );
  const coupon = rows[0];
  if (!coupon) throw badRequest('INVALID_COUPON', 'Coupon code is invalid or inactive.');

  const now = Date.now();
  if (coupon.starts_at && new Date(coupon.starts_at).getTime() > now) {
    throw badRequest('COUPON_NOT_STARTED', 'This coupon is not active yet.');
  }
  if (coupon.ends_at && new Date(coupon.ends_at).getTime() < now) {
    throw badRequest('COUPON_EXPIRED', 'This coupon has expired.');
  }
  if (subtotalPaise < Number(coupon.min_order_paise || 0)) {
    throw badRequest(
      'COUPON_MIN_ORDER',
      `Minimum order amount for this coupon is ₹${(Number(coupon.min_order_paise) / 100).toFixed(0)}.`
    );
  }

  if (coupon.usage_limit != null) {
    const totalUseRes = await db.query(
      `SELECT count(*)::int AS cnt FROM orders
       WHERE coupon_id = $1 AND status NOT IN ('cancelled','expired','refunded')`,
      [coupon.id]
    );
    if (totalUseRes.rows[0].cnt >= coupon.usage_limit) {
      throw badRequest('COUPON_EXHAUSTED', 'This coupon has reached its usage limit.');
    }
  }

  const userUseRes = await db.query(
    `SELECT count(*)::int AS cnt FROM orders
     WHERE coupon_id = $1 AND user_id = $2 AND status NOT IN ('cancelled','expired','refunded')`,
    [coupon.id, userId]
  );
  if (userUseRes.rows[0].cnt >= coupon.per_user_limit) {
    throw badRequest('COUPON_USER_LIMIT', 'You have already used this coupon.');
  }

  return { coupon, discountPaise: calculateCouponDiscount(coupon, subtotalPaise) };
}

async function isEligibleForWelcomeDiscount(db, userId) {
  const userRes = await db.query('SELECT referred_by FROM users WHERE id = $1 LIMIT 1', [userId]);
  if (!userRes.rows[0]?.referred_by) return false;

  const priorRes = await db.query(
    `SELECT 1 FROM orders
     WHERE user_id = $1
       AND status NOT IN ('pending','cancelled','expired','refunded')
     LIMIT 1`,
    [userId]
  );
  if (priorRes.rows[0]) return false;

  const welcomeUsed = await db.query(
    `SELECT 1 FROM orders
     WHERE user_id = $1
       AND referral_discount_paise > 0
       AND status NOT IN ('cancelled','expired','refunded')
     LIMIT 1`,
    [userId]
  );
  return !welcomeUsed.rows[0];
}

async function loadLineItemsForCheckout(db, userId, planId) {
  if (planId) {
    const { rows } = await db.query(
      'SELECT * FROM plans WHERE id = $1 AND is_active = true LIMIT 1',
      [planId]
    );
    if (!rows[0]) throw notFound('PLAN_NOT_FOUND', 'Selected plan not found.');
    const plan = rows[0];
    return {
      isDigital: true,
      items: [
        {
          productId: null,
          planId: plan.id,
          planKind: plan.kind,
          title: plan.name,
          unitPricePaise: Number(plan.price_paise),
          quantity: 1,
        },
      ],
    };
  }

  const { rows } = await db.query(
    `SELECT ci.quantity, p.*
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     WHERE ci.user_id = $1 AND p.is_active = true`,
    [userId]
  );
  if (rows.length === 0) {
    throw badRequest('CART_EMPTY', 'Your cart is empty.');
  }

  return {
    isDigital: false,
    items: rows.map((p) => ({
      productId: p.id,
      planId: null,
      title: p.name,
      unitPricePaise: Number(p.price_paise),
      quantity: Number(p.quantity),
      stock: Number(p.stock),
    })),
  };
}

async function calculateQuote(db, userId, { planId, couponCode, useWallet, walletAmountPaise }) {
  // Run sequentially so transactional pg Clients never overlap queries
  const { isDigital, items } = await loadLineItemsForCheckout(db, userId, planId);
  const referralCfg = await getSetting(db, 'referral', DEFAULT_REFERRAL);
  const shippingCfg = await getSetting(db, 'shipping', DEFAULT_SHIPPING);
  const walletBalance = await getWalletBalance(db, userId);

  const subtotalPaise = items.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0);
  const { coupon, discountPaise: rawCouponDiscount } = await evaluateCoupon(
    db,
    userId,
    couponCode,
    subtotalPaise
  );

  const welcomeEligible = await isEligibleForWelcomeDiscount(db, userId);
  const rawWelcomeDiscount = welcomeEligible
    ? Math.floor((subtotalPaise * Number(referralCfg.welcome_discount_pct || 0)) / 100)
    : 0;

  let appliedCoupon = coupon;
  let couponDiscountPaise = rawCouponDiscount;
  let referralDiscountPaise = rawWelcomeDiscount;

  if (!referralCfg.stack_with_coupons && couponDiscountPaise > 0 && referralDiscountPaise > 0) {
    if (referralDiscountPaise >= couponDiscountPaise) {
      appliedCoupon = null;
      couponDiscountPaise = 0;
    } else {
      referralDiscountPaise = 0;
    }
  }

  const afterDiscounts = Math.max(0, subtotalPaise - couponDiscountPaise - referralDiscountPaise);
  const shippingPaise = isDigital
    ? 0
    : afterDiscounts >= Number(shippingCfg.free_above_paise || 99900)
      ? 0
      : Number(shippingCfg.flat_fee_paise || 4900);

  const payableBeforeWallet = afterDiscounts + shippingPaise;
  let walletUsedPaise = 0;

  if (useWallet || (walletAmountPaise && walletAmountPaise > 0)) {
    const minRedeem = Number(referralCfg.min_redeem_paise || 0);
    if (walletBalance >= minRedeem) {
      const requested = walletAmountPaise ? Math.min(walletAmountPaise, walletBalance) : walletBalance;
      walletUsedPaise = Math.max(0, Math.min(requested, payableBeforeWallet));
    }
  }

  const totalPaise = Math.max(0, payableBeforeWallet - walletUsedPaise);

  return {
    isDigital,
    items,
    subtotalPaise,
    couponId: appliedCoupon?.id || null,
    couponCode: appliedCoupon?.code || null,
    couponDiscountPaise,
    referralDiscountPaise,
    shippingPaise,
    walletBalancePaise: walletBalance,
    walletUsedPaise,
    totalPaise,
  };
}

async function getCheckoutQuote(userId, input) {
  return calculateQuote(pool, userId, input);
}

async function restoreOrderStockAndWallet(client, order) {
  // Restore product stock
  const itemsRes = await client.query(
    'SELECT product_id, quantity FROM order_items WHERE order_id = $1 AND product_id IS NOT NULL',
    [order.id]
  );
  for (const item of itemsRes.rows) {
    await client.query('UPDATE products SET stock = stock + $2 WHERE id = $1', [
      item.product_id,
      item.quantity,
    ]);
  }

  // Restore wallet credits from redeem transactions for this order (once)
  const alreadyRestored = await client.query(
    `SELECT 1 FROM wallet_transactions WHERE order_id = $1 AND type = 'restore' LIMIT 1`,
    [order.id]
  );
  if (!alreadyRestored.rows[0]) {
    const redemptions = await client.query(
      `SELECT credit_id, user_id, amount_paise
       FROM wallet_transactions
       WHERE order_id = $1 AND type = 'redeem'`,
      [order.id]
    );
    for (const tx of redemptions.rows) {
      await client.query(
        'UPDATE wallet_credits SET remaining_paise = remaining_paise + $2 WHERE id = $1',
        [tx.credit_id, tx.amount_paise]
      );
      await client.query(
        `INSERT INTO wallet_transactions (user_id, credit_id, order_id, type, amount_paise)
         VALUES ($1, $2, $3, 'restore', $4)`,
        [tx.user_id, tx.credit_id, order.id, tx.amount_paise]
      );
    }
  }

  // Cancel any pending referral reward tied to this order
  await client.query(
    `UPDATE referral_rewards SET status = 'cancelled' WHERE order_id = $1 AND status = 'pending'`,
    [order.id]
  );
}

async function createReferralFraudFlags(client, order) {
  const userRes = await client.query(
    'SELECT id, referred_by FROM users WHERE id = $1 LIMIT 1',
    [order.user_id]
  );
  const referrerId = userRes.rows[0]?.referred_by;
  if (!referrerId) return;

  if (referrerId === order.user_id) {
    await client.query(
      `INSERT INTO referral_flags (user_id, order_id, reason, details)
       VALUES ($1, $2, 'SELF_REFERRAL', '{}'::jsonb)`,
      [order.user_id, order.id]
    );
    return;
  }

  // Check duplicate shipping pincode + phone against referrer's addresses
  if (order.shipping_address?.phone && order.shipping_address?.pincode) {
    const matchRes = await client.query(
      `SELECT 1 FROM addresses
       WHERE user_id = $1 AND phone = $2 AND pincode = $3
       LIMIT 1`,
      [referrerId, order.shipping_address.phone, order.shipping_address.pincode]
    );
    if (matchRes.rows[0]) {
      await client.query(
        `INSERT INTO referral_flags (user_id, order_id, reason, details)
         VALUES ($1, $2, 'SHARED_ADDRESS_PHONE', $3::jsonb)`,
        [order.user_id, order.id, JSON.stringify({ referrerId })]
      );
    }
  }
}

async function fulfilOrderInTx(client, orderId, { providerPaymentId = null, amountPaise = null } = {}) {
  const orderRes = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [orderId]);
  const order = orderRes.rows[0];
  if (!order) throw notFound('ORDER_NOT_FOUND', 'Order not found.');

  // Idempotent guard: already fulfilled
  if (['paid', 'processing', 'shipped', 'delivered', 'completed'].includes(order.status)) {
    return { alreadyFulfilled: true, order };
  }

  if (amountPaise != null && Number(amountPaise) !== Number(order.total_paise)) {
    throw badRequest('AMOUNT_MISMATCH', 'Captured payment amount does not match order total.');
  }

  // Handle late payment after order expired: re-reserve stock
  if (order.status === 'expired') {
    const itemsRes = await client.query(
      'SELECT product_id, quantity FROM order_items WHERE order_id = $1 AND product_id IS NOT NULL',
      [order.id]
    );
    for (const item of itemsRes.rows) {
      const upd = await client.query(
        'UPDATE products SET stock = stock - $2 WHERE id = $1 AND stock >= $2',
        [item.product_id, item.quantity]
      );
      if (upd.rowCount === 0) {
        throw conflict('LATE_PAYMENT_OUT_OF_STOCK', 'Order expired and item is now out of stock. Refund required.');
      }
    }
  }

  const paidOrderRes = await client.query(
    `UPDATE orders SET status = 'paid', paid_at = now() WHERE id = $1 RETURNING *`,
    [orderId]
  );
  const paidOrder = paidOrderRes.rows[0];

  if (providerPaymentId) {
    await client.query(
      `UPDATE payments
       SET provider_payment_id = COALESCE(provider_payment_id, $2),
           status = 'captured'
       WHERE order_id = $1`,
      [orderId, providerPaymentId]
    );
  }

  // Activate subscriptions & bookings for plan items
  const planItemsRes = await client.query(
    `SELECT oi.id AS order_item_id, p.*
     FROM order_items oi
     JOIN plans p ON p.id = oi.plan_id
     WHERE oi.order_id = $1 AND oi.plan_id IS NOT NULL`,
    [orderId]
  );

  let hasDigitalOnly = planItemsRes.rows.length > 0;
  for (const pi of planItemsRes.rows) {
    if (pi.kind === 'subscription') {
      // Renewal chains after any currently active subscription
      const activeSub = await client.query(
        `SELECT ends_at FROM subscriptions
         WHERE user_id = $1 AND status = 'active' AND ends_at > now()
         ORDER BY ends_at DESC LIMIT 1`,
        [paidOrder.user_id]
      );
      const startsAt = activeSub.rows[0] ? new Date(activeSub.rows[0].ends_at) : new Date();
      const endsAt = computePlanEndDate(startsAt, pi);

      await client.query(
        `INSERT INTO subscriptions (user_id, plan_id, order_item_id, starts_at, ends_at, status)
         VALUES ($1, $2, $3, $4, $5, 'active')
         ON CONFLICT (order_item_id) DO NOTHING`,
        [paidOrder.user_id, pi.id, pi.order_item_id, startsAt, endsAt]
      );
      // Also update users.premium_until so legacy Phase 2/3 chat endpoints unlock immediately
      await client.query(
        `UPDATE users
         SET premium_until = GREATEST(COALESCE(premium_until, now()), $2)
         WHERE id = $1`,
        [paidOrder.user_id, endsAt]
      );
    } else if (pi.kind === 'booking') {
      const startsAt = new Date();
      const endsAt = computePlanEndDate(startsAt, pi);
      await client.query(
        `INSERT INTO bookings (user_id, plan_id, order_item_id, starts_at, ends_at, status)
         VALUES ($1, $2, $3, $4, $5, 'confirmed')
         ON CONFLICT (order_item_id) DO NOTHING`,
        [paidOrder.user_id, pi.id, pi.order_item_id, startsAt, endsAt]
      );
    }
  }

  // Create pending referral reward if user was referred
  const userRes = await client.query('SELECT referred_by FROM users WHERE id = $1', [paidOrder.user_id]);
  const referrerId = userRes.rows[0]?.referred_by;
  if (referrerId && referrerId !== paidOrder.user_id) {
    const referralCfg = await getSetting(client, 'referral', DEFAULT_REFERRAL);
    const eligiblePaise = Math.max(
      0,
      Number(paidOrder.subtotal_paise) -
        Number(paidOrder.coupon_discount_paise) -
        Number(paidOrder.referral_discount_paise)
    );
    const prevRewardRes = await client.query(
      `SELECT 1 FROM referral_rewards WHERE referred_id = $1 AND status <> 'cancelled' LIMIT 1`,
      [paidOrder.user_id]
    );
    const pct = prevRewardRes.rows[0]
      ? Number(referralCfg.repeat_reward_pct || 5)
      : Number(referralCfg.first_reward_pct || 10);
    const rewardPaise = calculatePercentReward(eligiblePaise, pct, referralCfg.reward_cap_paise);

    if (rewardPaise > 0) {
      const prodCountRes = await client.query(
        'SELECT count(*)::int AS cnt FROM order_items WHERE order_id = $1 AND product_id IS NOT NULL',
        [orderId]
      );
      if (prodCountRes.rows[0].cnt > 0) hasDigitalOnly = false;
      const returnDays = Number(referralCfg.return_window_days || 7);
      const releaseAt = hasDigitalOnly
        ? new Date(Date.now() + returnDays * 24 * 60 * 60 * 1000)
        : null;

      await client.query(
        `INSERT INTO referral_rewards (referrer_id, referred_id, order_id, percent, amount_paise, status, release_at)
         VALUES ($1, $2, $3, $4, $5, 'pending', $6)
         ON CONFLICT (order_id) DO NOTHING`,
        [referrerId, paidOrder.user_id, orderId, pct, rewardPaise, releaseAt]
      );
    }

    await createReferralFraudFlags(client, paidOrder);
  }

  // Clear product cart only for product orders
  const hasProducts = await client.query(
    'SELECT 1 FROM order_items WHERE order_id = $1 AND product_id IS NOT NULL LIMIT 1',
    [orderId]
  );
  if (hasProducts.rows[0]) {
    await client.query('DELETE FROM cart_items WHERE user_id = $1', [paidOrder.user_id]);
  }

  return { alreadyFulfilled: false, order: paidOrder };
}

async function createOrder(userId, input, idempotencyKey) {
  if (!idempotencyKey) {
    throw badRequest('IDEMPOTENCY_KEY_REQUIRED', 'Provide an Idempotency-Key header or idempotencyKey body field.');
  }

  const created = await withTransaction(async (client) => {
    // 1. Lock user row to prevent double-spend of welcome discount or wallet
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);

    // 2. Idempotency check
    const existingRes = await client.query(
      'SELECT * FROM orders WHERE user_id = $1 AND idempotency_key = $2 LIMIT 1',
      [userId, idempotencyKey]
    );
    if (existingRes.rows[0]) {
      const existingOrder = existingRes.rows[0];
      const payRes = await client.query(
        'SELECT provider_order_id, status FROM payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1',
        [existingOrder.id]
      );
      return { reused: true, order: existingOrder, payment: payRes.rows[0] || null };
    }

    // 3. Recompute quote strictly from DB
    const quote = await calculateQuote(client, userId, input);

    // 4. Snapshot shipping address for physical orders
    let shippingAddress = null;
    if (!quote.isDigital && input.addressId) {
      const addrRes = await client.query(
        'SELECT name, phone, line1, line2, city, state, pincode FROM addresses WHERE id = $1 AND user_id = $2',
        [input.addressId, userId]
      );
      if (!addrRes.rows[0]) throw notFound('ADDRESS_NOT_FOUND', 'Shipping address not found.');
      shippingAddress = addrRes.rows[0];
    }

    // 5. Reserve stock atomically for product items
    for (const item of quote.items) {
      if (item.productId) {
        const upd = await client.query(
          'UPDATE products SET stock = stock - $2 WHERE id = $1 AND stock >= $2',
          [item.productId, item.quantity]
        );
        if (upd.rowCount === 0) {
          throw conflict('OUT_OF_STOCK', `${item.title} is out of stock.`);
        }
      }
    }

    // 6. Insert order row
    const orderRes = await client.query(
      `INSERT INTO orders (
         user_id, status, subtotal_paise, coupon_id, coupon_discount_paise,
         referral_discount_paise, wallet_used_paise, shipping_paise, total_paise,
         shipping_address, idempotency_key, expires_at
       )
       VALUES ($1, 'pending', $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, now() + ($11 || ' minutes')::interval)
       RETURNING *`,
      [
        userId,
        quote.subtotalPaise,
        quote.couponId,
        quote.couponDiscountPaise,
        quote.referralDiscountPaise,
        quote.walletUsedPaise,
        quote.shippingPaise,
        quote.totalPaise,
        shippingAddress ? JSON.stringify(shippingAddress) : null,
        idempotencyKey,
        String(env.ORDER_EXPIRY_MINUTES),
      ]
    );
    const order = orderRes.rows[0];

    // 7. Insert order items
    for (const item of quote.items) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, plan_id, title, unit_price_paise, quantity)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [order.id, item.productId, item.planId, item.title, item.unitPricePaise, item.quantity]
      );
    }

    // 8. Reserve wallet credits oldest-expiry-first with row locks
    if (quote.walletUsedPaise > 0) {
      let remainingToDebit = quote.walletUsedPaise;
      const creditsRes = await client.query(
        `SELECT * FROM wallet_credits
         WHERE user_id = $1 AND remaining_paise > 0 AND expires_at > now()
         ORDER BY expires_at ASC, created_at ASC
         FOR UPDATE`,
        [userId]
      );
      for (const credit of creditsRes.rows) {
        if (remainingToDebit <= 0) break;
        const take = Math.min(Number(credit.remaining_paise), remainingToDebit);
        await client.query(
          'UPDATE wallet_credits SET remaining_paise = remaining_paise - $2 WHERE id = $1',
          [credit.id, take]
        );
        await client.query(
          `INSERT INTO wallet_transactions (user_id, credit_id, order_id, type, amount_paise)
           VALUES ($1, $2, $3, 'redeem', $4)`,
          [userId, credit.id, order.id, take]
        );
        remainingToDebit -= take;
      }
      if (remainingToDebit > 0) {
        throw conflict('WALLET_INSUFFICIENT', 'Wallet balance changed. Please retry checkout.');
      }
    }

    // 9. If wallet covered 100%, fulfil directly without Razorpay
    if (order.total_paise === 0) {
      const fulfilled = await fulfilOrderInTx(client, order.id);
      return { reused: false, order: fulfilled.order, payment: null, paidByWallet: true };
    }

    return { reused: false, order, paidByWallet: false };
  });

  if (created.reused || created.paidByWallet) {
    return created;
  }

  // Create Razorpay order outside DB transaction
  const providerOrder = await razorpay.createProviderOrder({
    amountPaise: created.order.total_paise,
    receipt: created.order.id,
    notes: { orderId: created.order.id },
  });

  const payRes = await pool.query(
    `INSERT INTO payments (order_id, provider_order_id, amount_paise, status)
     VALUES ($1, $2, $3, 'created')
     RETURNING id, provider_order_id, amount_paise, status`,
    [created.order.id, providerOrder.providerOrderId, created.order.total_paise]
  );

  return {
    reused: false,
    order: created.order,
    payment: {
      ...payRes.rows[0],
      mode: providerOrder.mode,
      keyId: env.RAZORPAY_KEY_ID || null,
    },
  };
}

async function listMyOrders(userId, query) {
  const { page, limit, offset } = parsePagination(query);
  const countRes = await pool.query('SELECT count(*)::int AS total FROM orders WHERE user_id = $1', [
    userId,
  ]);
  const listRes = await pool.query(
    `SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
  );
  return {
    orders: listRes.rows,
    meta: buildMeta(page, limit, countRes.rows[0].total),
  };
}

async function getMyOrderById(userId, orderId) {
  const orderRes = await pool.query('SELECT * FROM orders WHERE id = $1 AND user_id = $2 LIMIT 1', [
    orderId,
    userId,
  ]);
  if (!orderRes.rows[0]) throw notFound('ORDER_NOT_FOUND', 'Order not found.');

  const [itemsRes, payRes] = await Promise.all([
    pool.query('SELECT * FROM order_items WHERE order_id = $1', [orderId]),
    pool.query('SELECT id, provider_order_id, provider_payment_id, amount_paise, status, created_at FROM payments WHERE order_id = $1 ORDER BY created_at DESC', [orderId]),
  ]);

  return {
    order: orderRes.rows[0],
    items: itemsRes.rows,
    payments: payRes.rows,
  };
}

async function cancelMyOrder(userId, orderId) {
  return withTransaction(async (client) => {
    const res = await client.query('SELECT * FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE', [
      orderId,
      userId,
    ]);
    const order = res.rows[0];
    if (!order) throw notFound('ORDER_NOT_FOUND', 'Order not found.');

    if (!['pending', 'paid'].includes(order.status)) {
      throw badRequest('CANNOT_CANCEL', `Orders in "${order.status}" status cannot be cancelled.`);
    }

    await restoreOrderStockAndWallet(client, order);
    const updatedRes = await client.query(
      `UPDATE orders SET status = 'cancelled' WHERE id = $1 RETURNING *`,
      [orderId]
    );
    return { order: updatedRes.rows[0] };
  });
}

module.exports = {
  getCheckoutQuote,
  createOrder,
  listMyOrders,
  getMyOrderById,
  cancelMyOrder,
  fulfilOrderInTx,
  restoreOrderStockAndWallet,
  getWalletBalance,
  getSetting,
  DEFAULT_REFERRAL,
};
