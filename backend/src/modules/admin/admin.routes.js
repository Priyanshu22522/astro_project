const express = require('express');
const { z } = require('zod');
const { pool, withTransaction } = require('../../db/pool');
const { requireAuth } = require('../../middleware/auth');
const { requireRole } = require('../../middleware/role');
const { validate } = require('../../middleware/validate');
const { sendSuccess, sendCreated } = require('../../utils/response');
const { notFound, badRequest } = require('../../utils/errors');
const { formatPublicUser } = require('../../utils/normalize');
const { parsePagination, buildMeta } = require('../../utils/pagination');
const razorpay = require('../../integrations/razorpay');
const { revokeAllUserRefreshTokens, writeAuditLog } = require('../auth/auth.repository');
const { restoreOrderStockAndWallet, getSetting, DEFAULT_REFERRAL } = require('../orders/orders.service');
const schema = require('./admin.schema');

const router = express.Router();
router.use(requireAuth);

const idParam = z.object({ id: z.string().uuid('Invalid ID') });
const slugKeyParam = z.object({ key: z.string().trim().min(1).max(80) });

const categoryBody = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(120),
  parentId: z.string().uuid().nullable().optional(),
});

const productBody = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(1).max(160),
  slug: z.string().trim().min(1).max(160),
  subtitle: z.string().trim().max(200).optional(),
  detail: z.string().trim().max(200).optional(),
  description: z.string().trim().max(4000).optional(),
  tag: z.string().trim().max(60).optional(),
  pricePaise: z.coerce.number().int().min(0),
  mrpPaise: z.coerce.number().int().min(0).nullable().optional(),
  stock: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  imageUrl: z.string().trim().max(500).optional(),
});

const couponBody = z.object({
  code: z.string().trim().min(2).max(40),
  type: z.enum(['percent', 'flat']),
  value: z.coerce.number().int().min(1),
  minOrderPaise: z.coerce.number().int().min(0).default(0),
  maxDiscountPaise: z.coerce.number().int().min(0).nullable().optional(),
  usageLimit: z.coerce.number().int().min(1).nullable().optional(),
  perUserLimit: z.coerce.number().int().min(1).default(1),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
  isActive: z.boolean().default(true),
});

const planBody = z.object({
  kind: z.enum(['subscription', 'booking']),
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  durationDays: z.coerce.number().int().min(1).nullable().optional(),
  durationMonths: z.coerce.number().int().min(1).nullable().optional(),
  pricePaise: z.coerce.number().int().min(0),
  questionsPerDay: z.coerce.number().int().min(0).nullable().optional(),
  benefits: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
}).refine(
  (d) => (d.durationDays != null ? 1 : 0) + (d.durationMonths != null ? 1 : 0) === 1,
  { message: 'Provide exactly one of durationDays or durationMonths' }
);

const recRuleBody = z.object({
  productId: z.string().uuid(),
  topic: z.string().trim().max(60).nullable().optional(),
  rashi: z.string().trim().max(60).nullable().optional(),
  nakshatra: z.string().trim().max(60).nullable().optional(),
  priority: z.coerce.number().int().default(0),
  isActive: z.boolean().default(true),
});

const orderStatusBody = z.object({
  status: z.enum(['pending', 'paid', 'processing', 'shipped', 'delivered', 'completed', 'cancelled', 'expired', 'refunded']),
});

// ======================== USERS ========================
router.get(
  '/users',
  requireRole('admin', 'staff'),
  validate({ query: schema.listUsersQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, role, status, q } = req.query;
      const offset = (page - 1) * limit;
      const where = [];
      const params = [];
      let idx = 1;

      if (role) {
        where.push(`role = $${idx++}`);
        params.push(role);
      }
      if (status) {
        where.push(`status = $${idx++}`);
        params.push(status);
      }
      if (q) {
        where.push(`(name ILIKE $${idx} OR email::text ILIKE $${idx} OR phone ILIKE $${idx})`);
        params.push(`%${q}%`);
        idx += 1;
      }

      const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const countRes = await pool.query(`SELECT count(*)::int AS total FROM users ${whereSql}`, params);
      const listRes = await pool.query(
        `SELECT * FROM users ${whereSql} ORDER BY created_at DESC LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, limit, offset]
      );

      return sendSuccess(
        res,
        { users: listRes.rows.map(formatPublicUser) },
        buildMeta(page, limit, countRes.rows[0].total)
      );
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/users/:id',
  requireRole('admin'),
  validate({ params: schema.userIdParamSchema, body: schema.updateUserSchema }),
  async (req, res, next) => {
    try {
      const targetId = req.params.id;
      const { role, status } = req.body;

      if (targetId === req.user.id && (status === 'blocked' || status === 'deleted')) {
        throw badRequest('SELF_MODIFICATION_DENIED', 'You cannot block or delete your own admin account.');
      }

      const result = await withTransaction(async (client) => {
        const beforeRes = await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [targetId]);
        const before = beforeRes.rows[0];
        if (!before) throw notFound('USER_NOT_FOUND', 'User not found.');

        const sets = [];
        const values = [targetId];
        let idx = 2;
        if (role !== undefined) {
          sets.push(`role = $${idx++}`);
          values.push(role);
        }
        if (status !== undefined) {
          sets.push(`status = $${idx++}`);
          values.push(status);
        }

        const afterRes = await client.query(
          `UPDATE users SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
          values
        );
        const after = afterRes.rows[0];

        if (status && status !== 'active') {
          await revokeAllUserRefreshTokens(client, targetId);
        }

        await writeAuditLog(client, {
          actorId: req.user.id,
          action: 'admin.update_user',
          entity: 'user',
          entityId: targetId,
          diff: {
            before: { role: before.role, status: before.status },
            after: { role: after.role, status: after.status },
          },
        });

        return after;
      });

      return sendSuccess(res, { user: formatPublicUser(result) });
    } catch (err) {
      return next(err);
    }
  }
);

// ======================== CATEGORIES CRUD ========================
router.get('/categories', requireRole('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM categories ORDER BY name ASC');
    return sendSuccess(res, { categories: rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/categories', requireRole('admin'), validate({ body: categoryBody }), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'INSERT INTO categories (name, slug, parent_id) VALUES ($1, $2, $3) RETURNING *',
      [req.body.name, req.body.slug, req.body.parentId || null]
    );
    await writeAuditLog(pool, { actorId: req.user.id, action: 'admin.create_category', entity: 'category', entityId: rows[0].id });
    return sendCreated(res, { category: rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/categories/:id', requireRole('admin'), validate({ params: idParam }), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM categories WHERE id = $1', [req.params.id]);
    if (!rowCount) throw notFound('CATEGORY_NOT_FOUND', 'Category not found.');
    return sendSuccess(res, { deleted: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
});

// ======================== PRODUCTS CRUD ========================
router.get('/products', requireRole('admin', 'staff'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const [countRes, listRes] = await Promise.all([
      pool.query('SELECT count(*)::int AS total FROM products'),
      pool.query('SELECT * FROM products ORDER BY created_at DESC LIMIT $1 OFFSET $2', [limit, offset]),
    ]);
    return sendSuccess(res, { products: listRes.rows }, buildMeta(page, limit, countRes.rows[0].total));
  } catch (err) {
    return next(err);
  }
});

router.post('/products', requireRole('admin'), validate({ body: productBody }), async (req, res, next) => {
  try {
    const p = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO products (category_id, name, slug, subtitle, detail, description, tag, price_paise, mrp_paise, stock, is_active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [
          req.body.categoryId, req.body.name, req.body.slug, req.body.subtitle || null,
          req.body.detail || null, req.body.description || null, req.body.tag || null,
          req.body.pricePaise, req.body.mrpPaise ?? null, req.body.stock, req.body.isActive,
        ]
      );
      if (req.body.imageUrl) {
        await client.query(
          'INSERT INTO product_images (product_id, url, position) VALUES ($1, $2, 0)',
          [rows[0].id, req.body.imageUrl]
        );
      }
      await writeAuditLog(client, { actorId: req.user.id, action: 'admin.create_product', entity: 'product', entityId: rows[0].id });
      return rows[0];
    });
    return sendCreated(res, { product: p });
  } catch (err) {
    return next(err);
  }
});

router.patch('/products/:id', requireRole('admin'), validate({ params: idParam, body: productBody.partial() }), async (req, res, next) => {
  try {
    const map = {
      categoryId: 'category_id', name: 'name', slug: 'slug', subtitle: 'subtitle',
      detail: 'detail', description: 'description', tag: 'tag',
      pricePaise: 'price_paise', mrpPaise: 'mrp_paise', stock: 'stock', isActive: 'is_active',
    };
    const sets = [];
    const values = [req.params.id];
    let idx = 2;
    for (const [k, col] of Object.entries(map)) {
      if (req.body[k] !== undefined) {
        sets.push(`${col} = $${idx++}`);
        values.push(req.body[k]);
      }
    }
    if (!sets.length) throw badRequest('NO_FIELDS', 'Provide at least one field to update.');
    const { rows } = await pool.query(`UPDATE products SET ${sets.join(', ')} WHERE id = $1 RETURNING *`, values);
    if (!rows[0]) throw notFound('PRODUCT_NOT_FOUND', 'Product not found.');
    await writeAuditLog(pool, { actorId: req.user.id, action: 'admin.update_product', entity: 'product', entityId: req.params.id });
    return sendSuccess(res, { product: rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/products/:id', requireRole('admin'), validate({ params: idParam }), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('UPDATE products SET is_active = false WHERE id = $1', [req.params.id]);
    if (!rowCount) throw notFound('PRODUCT_NOT_FOUND', 'Product not found.');
    return sendSuccess(res, { archived: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
});

// ======================== COUPONS CRUD ========================
router.get('/coupons', requireRole('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM coupons ORDER BY created_at DESC');
    return sendSuccess(res, { coupons: rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/coupons', requireRole('admin'), validate({ body: couponBody }), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `INSERT INTO coupons (code, type, value, min_order_paise, max_discount_paise, usage_limit, per_user_limit, starts_at, ends_at, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        req.body.code.toUpperCase(), req.body.type, req.body.value, req.body.minOrderPaise,
        req.body.maxDiscountPaise ?? null, req.body.usageLimit ?? null, req.body.perUserLimit,
        req.body.startsAt ?? null, req.body.endsAt ?? null, req.body.isActive,
      ]
    );
    await writeAuditLog(pool, { actorId: req.user.id, action: 'admin.create_coupon', entity: 'coupon', entityId: rows[0].id });
    return sendCreated(res, { coupon: rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/coupons/:id', requireRole('admin'), validate({ params: idParam }), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('UPDATE coupons SET is_active = false WHERE id = $1', [req.params.id]);
    if (!rowCount) throw notFound('COUPON_NOT_FOUND', 'Coupon not found.');
    return sendSuccess(res, { disabled: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
});

// ======================== PLANS CRUD ========================
router.get('/plans', requireRole('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM plans ORDER BY kind ASC, price_paise ASC');
    return sendSuccess(res, { plans: rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/plans', requireRole('admin'), validate({ body: planBody }), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `INSERT INTO plans (kind, name, slug, description, duration_days, duration_months, price_paise, questions_per_day, benefits, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10) RETURNING *`,
      [
        req.body.kind, req.body.name, req.body.slug || null, req.body.description || null,
        req.body.durationDays ?? null, req.body.durationMonths ?? null, req.body.pricePaise,
        req.body.questionsPerDay ?? null, JSON.stringify(req.body.benefits), req.body.isActive,
      ]
    );
    await writeAuditLog(pool, { actorId: req.user.id, action: 'admin.create_plan', entity: 'plan', entityId: rows[0].id });
    return sendCreated(res, { plan: rows[0] });
  } catch (err) {
    return next(err);
  }
});

// ======================== RECOMMENDATION RULES ========================
router.get('/recommendation-rules', requireRole('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT rr.*, p.name AS product_name FROM recommendation_rules rr
       JOIN products p ON p.id = rr.product_id ORDER BY rr.priority DESC`
    );
    return sendSuccess(res, { rules: rows });
  } catch (err) {
    return next(err);
  }
});

router.post('/recommendation-rules', requireRole('admin'), validate({ body: recRuleBody }), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `INSERT INTO recommendation_rules (product_id, topic, rashi, nakshatra, priority, is_active)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [req.body.productId, req.body.topic ?? null, req.body.rashi ?? null, req.body.nakshatra ?? null, req.body.priority, req.body.isActive]
    );
    return sendCreated(res, { rule: rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.delete('/recommendation-rules/:id', requireRole('admin'), validate({ params: idParam }), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query('DELETE FROM recommendation_rules WHERE id = $1', [req.params.id]);
    if (!rowCount) throw notFound('RULE_NOT_FOUND', 'Recommendation rule not found.');
    return sendSuccess(res, { deleted: true, id: req.params.id });
  } catch (err) {
    return next(err);
  }
});

// ======================== ORDERS & REFUNDS ========================
router.get('/orders', requireRole('admin', 'staff'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const [countRes, listRes] = await Promise.all([
      pool.query('SELECT count(*)::int AS total FROM orders'),
      pool.query(
        `SELECT o.*, u.name AS customer_name, u.email::text AS customer_email, u.phone AS customer_phone
         FROM orders o JOIN users u ON u.id = o.user_id
         ORDER BY o.created_at DESC LIMIT $1 OFFSET $2`,
        [limit, offset]
      ),
    ]);
    return sendSuccess(res, { orders: listRes.rows }, buildMeta(page, limit, countRes.rows[0].total));
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/orders/:id/status',
  requireRole('admin', 'staff'),
  validate({ params: idParam, body: orderStatusBody }),
  async (req, res, next) => {
    try {
      const updated = await withTransaction(async (client) => {
        const resOrder = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
        const order = resOrder.rows[0];
        if (!order) throw notFound('ORDER_NOT_FOUND', 'Order not found.');

        const isDelivered = req.body.status === 'delivered';
        const updRes = await client.query(
          `UPDATE orders
           SET status = $2,
               delivered_at = CASE WHEN $3 THEN COALESCE(delivered_at, now()) ELSE delivered_at END
           WHERE id = $1 RETURNING *`,
          [req.params.id, req.body.status, isDelivered]
        );

        if (isDelivered) {
          const refCfg = await getSetting(client, 'referral', DEFAULT_REFERRAL);
          const days = Number(refCfg.return_window_days || 7);
          await client.query(
            `UPDATE referral_rewards
             SET release_at = now() + ($2 || ' days')::interval
             WHERE order_id = $1 AND status = 'pending' AND release_at IS NULL`,
            [req.params.id, String(days)]
          );
        }

        await writeAuditLog(client, {
          actorId: req.user.id,
          action: 'admin.update_order_status',
          entity: 'order',
          entityId: req.params.id,
          diff: { before: order.status, after: req.body.status },
        });
        return updRes.rows[0];
      });
      return sendSuccess(res, { order: updated });
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/orders/:id/refund', requireRole('admin'), validate({ params: idParam }), async (req, res, next) => {
  try {
    const result = await withTransaction(async (client) => {
      const resOrder = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
      const order = resOrder.rows[0];
      if (!order) throw notFound('ORDER_NOT_FOUND', 'Order not found.');
      if (order.status === 'refunded') {
        return { alreadyRefunded: true, order };
      }

      const payRes = await client.query(
        'SELECT * FROM payments WHERE order_id = $1 AND status = $2 LIMIT 1',
        [req.params.id, 'captured']
      );
      let providerRefund = null;
      if (payRes.rows[0]) {
        providerRefund = await razorpay.createProviderRefund({
          providerPaymentId: payRes.rows[0].provider_payment_id,
          amountPaise: payRes.rows[0].amount_paise,
        });
        await client.query(`UPDATE payments SET status = 'refunded' WHERE id = $1`, [payRes.rows[0].id]);
      }

      await restoreOrderStockAndWallet(client, order);
      const updRes = await client.query(
        `UPDATE orders SET status = 'refunded' WHERE id = $1 RETURNING *`,
        [req.params.id]
      );
      await writeAuditLog(client, {
        actorId: req.user.id,
        action: 'admin.refund_order',
        entity: 'order',
        entityId: req.params.id,
      });
      return { order: updRes.rows[0], refund: providerRefund };
    });
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
});

// ======================== BOOKINGS & SUBSCRIPTIONS ========================
router.get('/bookings', requireRole('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT b.*, u.name AS customer_name, p.name AS plan_name
       FROM bookings b JOIN users u ON u.id = b.user_id JOIN plans p ON p.id = b.plan_id
       ORDER BY b.created_at DESC LIMIT 100`
    );
    return sendSuccess(res, { bookings: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/subscriptions', requireRole('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT s.*, u.name AS customer_name, p.name AS plan_name
       FROM subscriptions s JOIN users u ON u.id = s.user_id JOIN plans p ON p.id = s.plan_id
       ORDER BY s.created_at DESC LIMIT 100`
    );
    return sendSuccess(res, { subscriptions: rows });
  } catch (err) {
    return next(err);
  }
});

// ======================== SETTINGS ========================
router.get('/settings/:key', requireRole('admin', 'staff'), validate({ params: slugKeyParam }), async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM settings WHERE key = $1 LIMIT 1', [req.params.key]);
    if (!rows[0]) throw notFound('SETTING_NOT_FOUND', 'Setting key not found.');
    return sendSuccess(res, { setting: rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/settings/:key', requireRole('admin'), validate({ params: slugKeyParam }), async (req, res, next) => {
  try {
    const { value } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ($1, $2::jsonb, now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
       RETURNING *`,
      [req.params.key, JSON.stringify(value)]
    );
    await writeAuditLog(pool, {
      actorId: req.user.id,
      action: 'admin.update_setting',
      entity: 'setting',
      entityId: req.params.key,
    });
    return sendSuccess(res, { setting: rows[0] });
  } catch (err) {
    return next(err);
  }
});

// ======================== CONSULTATIONS, REFERRALS & REPORTS ========================
router.get('/consultations', requireRole('admin', 'staff'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const { rows } = await pool.query(
      `SELECT k.id, k.user_id, k.person_name, k.rashi, k.nakshatra, k.provider, k.is_sample, k.created_at,
              (SELECT count(*)::int FROM messages m WHERE m.kundli_id = k.id) AS message_count
       FROM kundlis k ORDER BY k.created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    return sendSuccess(res, { consultations: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/referrals', requireRole('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT rr.*, r1.email::text AS referrer_email, r2.email::text AS referred_email
       FROM referral_rewards rr
       JOIN users r1 ON r1.id = rr.referrer_id
       JOIN users r2 ON r2.id = rr.referred_id
       ORDER BY rr.created_at DESC LIMIT 100`
    );
    return sendSuccess(res, { referrals: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/referrals/flags', requireRole('admin', 'staff'), async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM referral_flags ORDER BY created_at DESC LIMIT 100'
    );
    return sendSuccess(res, { flags: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/reports/:type', requireRole('admin', 'staff'), async (req, res, next) => {
  try {
    const { type } = req.params;
    let data;
    if (type === 'users') {
      const { rows } = await pool.query(
        `SELECT count(*)::int AS total_users,
                count(*) FILTER (WHERE status = 'active')::int AS active_users,
                count(*) FILTER (WHERE role = 'admin')::int AS admins,
                count(*) FILTER (WHERE premium_until > now())::int AS premium_users
         FROM users`
      );
      data = rows[0];
    } else if (type === 'active-users') {
      const { rows } = await pool.query(
        `SELECT count(*)::int AS active_last_7d FROM users WHERE last_login_at > now() - interval '7 days'`
      );
      data = rows[0];
    } else if (type === 'sales') {
      const { rows } = await pool.query(
        `SELECT count(*)::int AS paid_orders,
                COALESCE(sum(total_paise), 0)::bigint AS revenue_paise,
                COALESCE(sum(wallet_used_paise), 0)::bigint AS wallet_redeemed_paise
         FROM orders WHERE status IN ('paid','processing','shipped','delivered','completed')`
      );
      data = rows[0];
    } else if (type === 'subscriptions') {
      const { rows } = await pool.query(
        `SELECT status, count(*)::int AS count FROM subscriptions GROUP BY status`
      );
      data = { breakdown: rows };
    } else if (type === 'bookings') {
      const { rows } = await pool.query(
        `SELECT status, count(*)::int AS count FROM bookings GROUP BY status`
      );
      data = { breakdown: rows };
    } else if (type === 'referrals') {
      const { rows } = await pool.query(
        `SELECT status, count(*)::int AS count, COALESCE(sum(amount_paise), 0)::bigint AS total_paise
         FROM referral_rewards GROUP BY status`
      );
      data = { breakdown: rows };
    } else {
      throw badRequest('UNKNOWN_REPORT_TYPE', `Unsupported report type "${type}".`);
    }
    return sendSuccess(res, { type, report: data });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
