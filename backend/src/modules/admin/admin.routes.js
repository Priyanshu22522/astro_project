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
const { creditTokensInTx, debitTokensInTx, tokensToCoins, TOKENS_PER_COIN } = require('../wallet/tokens.routes');
const { createNotification } = require('../notifications/notifications.routes');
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

// ======================== OVERVIEW & ANALYTICS ========================
function rangeToInterval(range) {
  switch (range) {
    case 'daily': return '1 day';
    case 'weekly': return '7 days';
    case 'yearly': return '365 days';
    case 'monthly':
    default: return '30 days';
  }
}

router.get('/overview', requireRole('admin', 'staff'), async (req, res, next) => {
  try {
    const range = ['daily', 'weekly', 'monthly', 'yearly'].includes(req.query.range)
      ? req.query.range
      : 'monthly';
    const interval = rangeToInterval(range);

    const [usersRes, panditsRes, subsRes, ordersRes, creditsRes, consultsRes, activityRes] =
      await Promise.all([
        pool.query(
          `SELECT
             count(*) FILTER (WHERE role = 'customer' AND status <> 'deleted')::int AS total_customers,
             count(*) FILTER (WHERE role = 'customer' AND created_at >= now() - $1::interval)::int AS new_customers,
             count(*) FILTER (WHERE role = 'pandit' AND status <> 'deleted')::int AS total_pandits,
             count(*) FILTER (WHERE role = 'pandit' AND created_at >= now() - $1::interval)::int AS new_pandits
           FROM users`,
          [interval]
        ),
        pool.query(
          `SELECT
             count(*) FILTER (WHERE verification_status = 'approved')::int AS approved_pandits,
             count(*) FILTER (WHERE verification_status = 'pending')::int AS pending_pandits,
             count(*) FILTER (WHERE verification_status = 'rejected')::int AS rejected_pandits,
             count(*) FILTER (WHERE verification_status = 'suspended')::int AS suspended_pandits
           FROM pandit_profiles`
        ),
        pool.query(
          `SELECT count(*) FILTER (WHERE status = 'active' AND ends_at > now())::int AS active_subscriptions
           FROM subscriptions`
        ),
        pool.query(
          `SELECT
             COALESCE(sum(amount_paise) FILTER (WHERE status = 'captured'), 0)::bigint AS order_revenue_paise,
             count(*) FILTER (WHERE status = 'captured')::int AS order_success_count,
             count(*) FILTER (WHERE status = 'created')::int AS order_pending_count,
             count(*) FILTER (WHERE status = 'failed')::int AS order_failed_count
           FROM payments`
        ),
        pool.query(
          `SELECT
             COALESCE(sum(amount_paise) FILTER (WHERE status = 'captured'), 0)::bigint AS credit_revenue_paise,
             count(*) FILTER (WHERE status = 'captured')::int AS credit_success_count,
             count(*) FILTER (WHERE status = 'created')::int AS credit_pending_count,
             count(*) FILTER (WHERE status = 'failed')::int AS credit_failed_count
           FROM credit_purchases`
        ),
        pool.query(
          `SELECT
             count(*)::int AS total_consultations,
             count(*) FILTER (WHERE status = 'pending')::int AS pending_consultations,
             count(*) FILTER (WHERE status = 'completed')::int AS completed_consultations
           FROM consultations`
        ),
        pool.query(
          `SELECT
             (SELECT count(*)::int FROM messages WHERE role = 'user') AS total_questions,
             (SELECT count(*)::int FROM messages WHERE role = 'user' AND created_at >= now() - $1::interval) AS range_questions,
             (SELECT count(*)::int FROM kundlis) AS total_kundlis,
             (SELECT count(*)::int FROM kundlis WHERE created_at >= now() - $1::interval) AS range_kundlis`,
          [interval]
        ),
      ]);

    const u = usersRes.rows[0];
    const p = panditsRes.rows[0];
    const s = subsRes.rows[0];
    const o = ordersRes.rows[0];
    const cr = creditsRes.rows[0];
    const co = consultsRes.rows[0];
    const a = activityRes.rows[0];

    return sendSuccess(res, {
      range,
      stats: {
        totalCustomers: u.total_customers,
        newCustomers: u.new_customers,
        totalPandits: u.total_pandits,
        newPandits: u.new_pandits,
        approvedPandits: p.approved_pandits,
        pendingPandits: p.pending_pandits,
        rejectedPandits: p.rejected_pandits,
        suspendedPandits: p.suspended_pandits,
        activeSubscriptions: s.active_subscriptions,
        totalRevenuePaise: Number(o.order_revenue_paise) + Number(cr.credit_revenue_paise),
        orderRevenuePaise: Number(o.order_revenue_paise),
        creditRevenuePaise: Number(cr.credit_revenue_paise),
        successfulPayments: o.order_success_count + cr.credit_success_count,
        pendingPayments: o.order_pending_count + cr.credit_pending_count,
        failedPayments: o.order_failed_count + cr.credit_failed_count,
        totalConsultations: co.total_consultations,
        pendingConsultations: co.pending_consultations,
        completedConsultations: co.completed_consultations,
        totalQuestionsAsked: a.total_questions,
        rangeQuestionsAsked: a.range_questions,
        totalKundlisGenerated: a.total_kundlis,
        rangeKundlisGenerated: a.range_kundlis,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/analytics', requireRole('admin', 'staff'), async (req, res, next) => {
  try {
    const range = ['daily', 'weekly', 'monthly', 'yearly'].includes(req.query.range)
      ? req.query.range
      : 'monthly';
    const interval = rangeToInterval(range);
    const trunc = range === 'yearly' ? 'month' : 'day';

    const [revSeries, revSplit, regGrowth, consultBreakdown, topCustomers, popularPlans] =
      await Promise.all([
        pool.query(
          `SELECT to_char(date_trunc($2, created_at), 'YYYY-MM-DD') AS period,
                  COALESCE(sum(amount_paise), 0)::bigint AS revenue_paise
           FROM (
             SELECT created_at, amount_paise FROM payments WHERE status = 'captured' AND created_at >= now() - $1::interval
             UNION ALL
             SELECT created_at, amount_paise FROM credit_purchases WHERE status = 'captured' AND created_at >= now() - $1::interval
           ) combined
           GROUP BY 1 ORDER BY 1 ASC`,
          [interval, trunc]
        ),
        pool.query(
          `SELECT
             COALESCE((SELECT sum(oi.unit_price_paise * oi.quantity)
                       FROM order_items oi
                       JOIN orders o ON o.id = oi.order_id
                       JOIN plans p ON p.id = oi.plan_id
                       WHERE p.kind = 'subscription' AND o.status IN ('paid','processing','shipped','delivered','completed')), 0)::bigint AS subscription_paise,
             COALESCE((SELECT sum(amount_paise) FROM credit_purchases WHERE kind = 'question' AND status = 'captured'), 0)::bigint AS question_paise,
             COALESCE((SELECT sum(amount_paise) FROM credit_purchases WHERE kind = 'kundli' AND status = 'captured'), 0)::bigint AS kundli_paise,
             COALESCE((SELECT sum(oi.unit_price_paise * oi.quantity)
                       FROM order_items oi
                       JOIN orders o ON o.id = oi.order_id
                       WHERE oi.product_id IS NOT NULL AND o.status IN ('paid','processing','shipped','delivered','completed')), 0)::bigint AS remedies_paise`
        ),
        pool.query(
          `SELECT to_char(date_trunc($2, created_at), 'YYYY-MM-DD') AS period,
                  count(*) FILTER (WHERE role = 'customer')::int AS customers,
                  count(*) FILTER (WHERE role = 'pandit')::int AS pandits
           FROM users
           WHERE created_at >= now() - $1::interval
           GROUP BY 1 ORDER BY 1 ASC`,
          [interval, trunc]
        ),
        pool.query(`SELECT status, count(*)::int AS count FROM consultations GROUP BY status`),
        pool.query(
          `SELECT u.id, u.name, u.email::text AS email,
                  (SELECT count(*)::int FROM messages m WHERE m.user_id = u.id AND m.role = 'user') AS questions,
                  (SELECT count(*)::int FROM kundlis k WHERE k.user_id = u.id) AS kundlis,
                  u.token_balance::bigint AS token_balance
           FROM users u
           WHERE u.role = 'customer' AND u.status = 'active'
           ORDER BY questions DESC, kundlis DESC
           LIMIT 10`
        ),
        pool.query(
          `SELECT p.name, p.kind, count(oi.id)::int AS orders,
                  COALESCE(sum(oi.unit_price_paise * oi.quantity), 0)::bigint AS revenue_paise
           FROM plans p
           LEFT JOIN order_items oi ON oi.plan_id = p.id
           GROUP BY p.id ORDER BY orders DESC LIMIT 8`
        ),
      ]);

    return sendSuccess(res, {
      range,
      revenueSeries: revSeries.rows.map((r) => ({ period: r.period, revenuePaise: Number(r.revenue_paise) })),
      revenueSplit: {
        subscriptionPaise: Number(revSplit.rows[0].subscription_paise),
        questionPaise: Number(revSplit.rows[0].question_paise),
        kundliPaise: Number(revSplit.rows[0].kundli_paise),
        remediesPaise: Number(revSplit.rows[0].remedies_paise),
      },
      registrationGrowth: regGrowth.rows,
      consultationBreakdown: consultBreakdown.rows,
      topCustomers: topCustomers.rows.map((c) => ({ ...c, token_balance: Number(c.token_balance) })),
      popularServices: popularPlans.rows.map((p) => ({ ...p, revenue_paise: Number(p.revenue_paise) })),
    });
  } catch (err) {
    return next(err);
  }
});

// ======================== AUDIT LOGS ========================
router.get('/audit-logs', requireRole('admin', 'staff'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const action = req.query.action ? String(req.query.action).trim() : '';
    const where = action ? `WHERE al.action ILIKE $1` : '';
    const params = action ? [`%${action}%`] : [];
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;

    const [countRes, listRes] = await Promise.all([
      pool.query(`SELECT count(*)::int AS total FROM audit_logs al ${where}`, params),
      pool.query(
        `SELECT al.*, u.name AS actor_name, u.email::text AS actor_email, u.role AS actor_role
         FROM audit_logs al
         LEFT JOIN users u ON u.id = al.actor_id
         ${where}
         ORDER BY al.created_at DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, limit, offset]
      ),
    ]);

    return sendSuccess(res, { logs: listRes.rows }, buildMeta(page, limit, countRes.rows[0].total));
  } catch (err) {
    return next(err);
  }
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

router.get(
  '/users/:id',
  requireRole('admin', 'staff'),
  validate({ params: schema.userIdParamSchema }),
  async (req, res, next) => {
    try {
      const id = req.params.id;
      const userRes = await pool.query('SELECT * FROM users WHERE id = $1 LIMIT 1', [id]);
      const user = userRes.rows[0];
      if (!user) throw notFound('USER_NOT_FOUND', 'User not found.');

      const [subsRes, kundlisRes, qCountRes, ordersRes, credRes, walletTxRes, consultsRes] =
        await Promise.all([
          pool.query(
            `SELECT s.*, p.name AS plan_name, p.price_paise
             FROM subscriptions s JOIN plans p ON p.id = s.plan_id
             WHERE s.user_id = $1 ORDER BY s.created_at DESC LIMIT 10`,
            [id]
          ),
          pool.query(
            `SELECT id, person_name, dob, place, rashi, nakshatra, is_sample, created_at
             FROM kundlis WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
            [id]
          ),
          pool.query(
            `SELECT count(*)::int AS total_questions,
                    count(*) FILTER (WHERE paid_source = 'free')::int AS free_questions,
                    count(*) FILTER (WHERE paid_source = 'paid_question')::int AS paid_questions
             FROM messages WHERE user_id = $1 AND role = 'user'`,
            [id]
          ),
          pool.query(
            `SELECT id, status, total_paise, created_at FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 15`,
            [id]
          ),
          pool.query(
            `SELECT id, kind, quantity, amount_paise, status, provider_order_id, provider_payment_id, created_at
             FROM credit_purchases WHERE user_id = $1 ORDER BY created_at DESC LIMIT 15`,
            [id]
          ),
          pool.query(
            `SELECT id, type, tokens, coins, reason, balance_after, created_at
             FROM token_wallet_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
            [id]
          ),
          pool.query(
            `SELECT c.id, c.topic, c.status, c.fee_paise, c.created_at, u.name AS pandit_name
             FROM consultations c JOIN users u ON u.id = c.pandit_id
             WHERE c.user_id = $1 ORDER BY c.created_at DESC LIMIT 15`,
            [id]
          ),
        ]);

      return sendSuccess(res, {
        user: {
          ...formatPublicUser(user),
          suspensionReason: user.suspension_reason || null,
          suspendedAt: user.suspended_at || null,
          tokenBalance: Number(user.token_balance || 0),
          coinBalance: tokensToCoins(user.token_balance || 0),
          paidQuestionCredits: Number(user.paid_question_credits || 0),
          paidKundliCredits: Number(user.paid_kundli_credits || 0),
        },
        subscriptions: subsRes.rows,
        kundlis: kundlisRes.rows,
        questionUsage: qCountRes.rows[0],
        orders: ordersRes.rows,
        creditPurchases: credRes.rows,
        walletTransactions: walletTxRes.rows,
        consultations: consultsRes.rows,
      });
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
      const { role, status, reason } = req.body;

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
          if (status === 'blocked') {
            sets.push(`suspension_reason = $${idx++}`);
            values.push(reason || null);
            sets.push(`suspended_at = now()`);
          } else if (status === 'active') {
            sets.push(`suspension_reason = NULL`);
            sets.push(`suspended_at = NULL`);
          }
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
          action: status === 'blocked' ? 'admin.suspend_user' : 'admin.update_user',
          entity: 'user',
          entityId: targetId,
          diff: {
            before: { role: before.role, status: before.status },
            after: { role: after.role, status: after.status },
            reason: reason || null,
          },
        });

        if (status && status !== before.status) {
          await createNotification(client, {
            userId: targetId,
            type: status === 'active' ? 'success' : 'warning',
            title: status === 'active' ? 'Account reactivated' : 'Account status updated',
            message:
              status === 'active'
                ? 'Your Nakshatra Aura account is now active.'
                : `Your account has been ${status}.${reason ? ` Reason: ${reason}` : ''}`,
          });
        }

        return after;
      });

      return sendSuccess(res, { user: formatPublicUser(result) });
    } catch (err) {
      return next(err);
    }
  }
);

// ======================== PANDIT VERIFICATION ========================
router.get('/pandits', requireRole('admin', 'staff'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const status = req.query.status ? String(req.query.status).trim() : '';
    const q = req.query.q ? String(req.query.q).trim() : '';
    const where = [`u.role = 'pandit'`];
    const params = [];
    let idx = 1;

    if (['pending', 'approved', 'rejected', 'suspended'].includes(status)) {
      where.push(`pp.verification_status = $${idx++}`);
      params.push(status);
    }
    if (q) {
      where.push(`(u.name ILIKE $${idx} OR u.email::text ILIKE $${idx} OR u.phone ILIKE $${idx})`);
      params.push(`%${q}%`);
      idx += 1;
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;
    const [countRes, listRes] = await Promise.all([
      pool.query(
        `SELECT count(*)::int AS total FROM pandit_profiles pp JOIN users u ON u.id = pp.user_id ${whereSql}`,
        params
      ),
      pool.query(
        `SELECT pp.*, u.name, u.email::text AS email, u.phone, u.status AS user_status, u.created_at AS joined_at,
                (SELECT count(*)::int FROM consultations c WHERE c.pandit_id = pp.user_id) AS total_consultations
         FROM pandit_profiles pp
         JOIN users u ON u.id = pp.user_id
         ${whereSql}
         ORDER BY
           CASE pp.verification_status WHEN 'pending' THEN 1 WHEN 'approved' THEN 2 WHEN 'rejected' THEN 3 ELSE 4 END,
           pp.created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, limit, offset]
      ),
    ]);

    return sendSuccess(
      res,
      { pandits: listRes.rows },
      buildMeta(page, limit, countRes.rows[0].total)
    );
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/pandits/:id/verify',
  requireRole('admin'),
  validate({ params: idParam, body: schema.panditVerifySchema }),
  async (req, res, next) => {
    try {
      const panditId = req.params.id;
      const { verificationStatus, rejectionReason, adminNotes, docsRequested, docsRequestNote } = req.body;

      if (verificationStatus === 'rejected' && !rejectionReason?.trim()) {
        throw badRequest('REJECTION_REASON_REQUIRED', 'Please provide a reason when rejecting a Pandit application.');
      }

      const updated = await withTransaction(async (client) => {
        const beforeRes = await client.query(
          'SELECT * FROM pandit_profiles WHERE user_id = $1 FOR UPDATE',
          [panditId]
        );
        const before = beforeRes.rows[0];
        if (!before) throw notFound('PANDIT_NOT_FOUND', 'Pandit application not found.');

        const isApproved = verificationStatus === 'approved';
        const { rows } = await client.query(
          `UPDATE pandit_profiles
           SET verification_status = $2,
               is_verified = $3,
               rejection_reason = CASE WHEN $2 = 'rejected' THEN $4 ELSE NULL END,
               admin_notes = COALESCE($5, admin_notes),
               docs_requested = COALESCE($6, false),
               docs_request_note = CASE WHEN COALESCE($6, false) THEN $7 ELSE NULL END,
               verified_at = CASE WHEN $3 THEN now() ELSE verified_at END,
               verified_by = $8
           WHERE user_id = $1
           RETURNING *`,
          [
            panditId,
            verificationStatus,
            isApproved,
            rejectionReason || null,
            adminNotes ?? null,
            Boolean(docsRequested),
            docsRequestNote || null,
            req.user.id,
          ]
        );

        await writeAuditLog(client, {
          actorId: req.user.id,
          action: `admin.pandit_${verificationStatus}`,
          entity: 'pandit',
          entityId: panditId,
          diff: {
            before: before.verification_status,
            after: verificationStatus,
            rejectionReason: rejectionReason || null,
            docsRequested: Boolean(docsRequested),
          },
        });

        let title = 'Pandit application updated';
        let message = `Your verification status is now ${verificationStatus}.`;
        let notifType = 'pandit';
        if (verificationStatus === 'approved') {
          title = 'Congratulations! Profile approved';
          message = 'Your Pandit profile is now approved and live in the public astrologer directory.';
          notifType = 'success';
        } else if (verificationStatus === 'rejected') {
          title = 'Pandit application rejected';
          message = `Your application could not be approved. Reason: ${rejectionReason}`;
          notifType = 'warning';
        } else if (verificationStatus === 'suspended') {
          title = 'Pandit profile suspended';
          message = `Your profile has been suspended from the directory.${adminNotes ? ` Note: ${adminNotes}` : ''}`;
          notifType = 'warning';
        } else if (docsRequested) {
          title = 'Additional documents requested';
          message = docsRequestNote || 'Please upload additional verification documents in your Pandit profile.';
          notifType = 'info';
        }

        await createNotification(client, {
          userId: panditId,
          type: notifType,
          title,
          message,
          link: '/pandit/profile',
        });

        return rows[0];
      });

      return sendSuccess(res, { pandit: updated });
    } catch (err) {
      return next(err);
    }
  }
);

// ======================== PAYMENTS & WALLETS ========================
router.get('/payments', requireRole('admin', 'staff'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const status = req.query.status ? String(req.query.status).trim() : '';
    const q = req.query.q ? String(req.query.q).trim() : '';

    const where = [];
    const params = [];
    let idx = 1;
    if (status) {
      where.push(`tx.status = $${idx++}`);
      params.push(status);
    }
    if (q) {
      where.push(
        `(tx.provider_order_id ILIKE $${idx} OR COALESCE(tx.provider_payment_id, '') ILIKE $${idx} OR COALESCE(tx.customer_email, '') ILIKE $${idx} OR COALESCE(tx.customer_name, '') ILIKE $${idx})`
      );
      params.push(`%${q}%`);
      idx += 1;
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const baseSql = `
      SELECT p.id, 'order' AS source, p.order_id AS ref_id, p.provider_order_id, p.provider_payment_id,
             p.amount_paise, p.payment_method, p.status, p.failure_reason, p.created_at,
             u.id AS customer_id, u.name AS customer_name, u.email::text AS customer_email, u.phone AS customer_phone,
             'Store / Plan Order' AS description
      FROM payments p
      JOIN orders o ON o.id = p.order_id
      JOIN users u ON u.id = o.user_id
      UNION ALL
      SELECT cp.id, 'credit_' || cp.kind AS source, cp.id AS ref_id, cp.provider_order_id, cp.provider_payment_id,
             cp.amount_paise, cp.payment_method, cp.status, cp.failure_reason, cp.created_at,
             u.id AS customer_id, u.name AS customer_name, u.email::text AS customer_email, u.phone AS customer_phone,
             (cp.quantity || ' ' || cp.kind || ' credit(s)') AS description
      FROM credit_purchases cp
      JOIN users u ON u.id = cp.user_id
    `;

    const [countRes, listRes] = await Promise.all([
      pool.query(`SELECT count(*)::int AS total FROM (${baseSql}) tx ${whereSql}`, params),
      pool.query(
        `SELECT * FROM (${baseSql}) tx ${whereSql} ORDER BY tx.created_at DESC LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, limit, offset]
      ),
    ]);

    return sendSuccess(
      res,
      { payments: listRes.rows.map((r) => ({ ...r, amount_paise: Number(r.amount_paise) })) },
      buildMeta(page, limit, countRes.rows[0].total)
    );
  } catch (err) {
    return next(err);
  }
});

router.get('/wallets', requireRole('admin', 'staff'), async (req, res, next) => {
  try {
    const { page, limit, offset } = parsePagination(req.query);
    const q = req.query.q ? String(req.query.q).trim() : '';
    const where = [`status <> 'deleted'`];
    const params = [];
    let idx = 1;
    if (q) {
      where.push(`(name ILIKE $${idx} OR email::text ILIKE $${idx} OR phone ILIKE $${idx})`);
      params.push(`%${q}%`);
      idx += 1;
    }
    const whereSql = `WHERE ${where.join(' AND ')}`;

    const [countRes, usersRes, txRes] = await Promise.all([
      pool.query(`SELECT count(*)::int AS total FROM users ${whereSql}`, params),
      pool.query(
        `SELECT id, name, email::text AS email, phone, role, token_balance, paid_question_credits, paid_kundli_credits
         FROM users ${whereSql}
         ORDER BY token_balance DESC, created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, limit, offset]
      ),
      pool.query(
        `SELECT twt.*, u.name AS user_name, u.email::text AS user_email
         FROM token_wallet_transactions twt
         JOIN users u ON u.id = twt.user_id
         ORDER BY twt.created_at DESC
         LIMIT 50`
      ),
    ]);

    return sendSuccess(
      res,
      {
        tokensPerCoin: TOKENS_PER_COIN,
        wallets: usersRes.rows.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          role: u.role,
          tokenBalance: Number(u.token_balance || 0),
          coinBalance: tokensToCoins(u.token_balance || 0),
          paidQuestionCredits: Number(u.paid_question_credits || 0),
          paidKundliCredits: Number(u.paid_kundli_credits || 0),
        })),
        recentTransactions: txRes.rows,
      },
      buildMeta(page, limit, countRes.rows[0].total)
    );
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/wallets/:id/adjust',
  requireRole('admin'),
  validate({ params: idParam, body: schema.walletAdjustSchema }),
  async (req, res, next) => {
    try {
      const targetUserId = req.params.id;
      const { type, tokens, reason } = req.body;

      const result = await withTransaction(async (client) => {
        const fn = type === 'credit' ? creditTokensInTx : debitTokensInTx;
        const adj = await fn(client, {
          userId: targetUserId,
          tokens,
          reason: `Admin adjustment: ${reason}`,
          referenceId: `admin:${req.user.id}`,
        });

        await writeAuditLog(client, {
          actorId: req.user.id,
          action: `admin.wallet_${type}`,
          entity: 'wallet',
          entityId: targetUserId,
          diff: { type, tokens, coins: tokensToCoins(tokens), reason, balanceAfter: adj.balanceAfter },
        });

        await createNotification(client, {
          userId: targetUserId,
          type: 'wallet',
          title: type === 'credit' ? 'Tokens credited' : 'Tokens adjusted',
          message: `${type === 'credit' ? '+' : '-'}${tokens} tokens (${tokensToCoins(tokens)} coins). Reason: ${reason}`,
          link: '/account/referrals',
        });

        return adj;
      });

      return sendSuccess(res, result);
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
    const [listRes, revRes] = await Promise.all([
      pool.query(
        `SELECT s.*, u.name AS customer_name, u.email::text AS customer_email, p.name AS plan_name, p.price_paise
         FROM subscriptions s JOIN users u ON u.id = s.user_id JOIN plans p ON p.id = s.plan_id
         ORDER BY s.created_at DESC LIMIT 200`
      ),
      pool.query(
        `SELECT
           count(*) FILTER (WHERE s.status = 'active' AND s.ends_at > now())::int AS active_count,
           count(*) FILTER (WHERE s.status = 'expired' OR s.ends_at <= now())::int AS expired_count,
           COALESCE(sum(p.price_paise), 0)::bigint AS total_revenue_paise
         FROM subscriptions s JOIN plans p ON p.id = s.plan_id`
      ),
    ]);
    return sendSuccess(res, {
      subscriptions: listRes.rows,
      summary: {
        activeCount: revRes.rows[0].active_count,
        expiredCount: revRes.rows[0].expired_count,
        totalRevenuePaise: Number(revRes.rows[0].total_revenue_paise),
      },
    });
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
    const status = req.query.status ? String(req.query.status).trim() : '';
    const dispute = req.query.dispute ? String(req.query.dispute).trim() : '';
    const where = [];
    const params = [];
    let idx = 1;
    if (status) {
      where.push(`c.status = $${idx++}`);
      params.push(status);
    }
    if (dispute) {
      where.push(`c.dispute_status = $${idx++}`);
      params.push(dispute);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [countRes, listRes] = await Promise.all([
      pool.query(`SELECT count(*)::int AS total FROM consultations c ${whereSql}`, params),
      pool.query(
        `SELECT c.*, u.name AS customer_name, u.email::text AS customer_email,
                pu.name AS pandit_name, pu.email::text AS pandit_email
         FROM consultations c
         JOIN users u ON u.id = c.user_id
         JOIN users pu ON pu.id = c.pandit_id
         ${whereSql}
         ORDER BY c.created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, limit, offset]
      ),
    ]);
    return sendSuccess(
      res,
      { consultations: listRes.rows },
      buildMeta(page, limit, countRes.rows[0].total)
    );
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/consultations/:id/dispute',
  requireRole('admin', 'staff'),
  validate({ params: idParam, body: schema.disputeUpdateSchema }),
  async (req, res, next) => {
    try {
      const { rows } = await pool.query(
        `UPDATE consultations
         SET dispute_status = $2, dispute_notes = COALESCE($3, dispute_notes)
         WHERE id = $1
         RETURNING *`,
        [req.params.id, req.body.disputeStatus, req.body.disputeNotes ?? null]
      );
      if (!rows[0]) throw notFound('CONSULTATION_NOT_FOUND', 'Consultation not found.');
      await writeAuditLog(pool, {
        actorId: req.user.id,
        action: 'admin.update_consultation_dispute',
        entity: 'consultation',
        entityId: req.params.id,
        diff: { disputeStatus: req.body.disputeStatus, notes: req.body.disputeNotes || null },
      });
      return sendSuccess(res, { consultation: rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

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
