const express = require('express');
const { z } = require('zod');
const { pool } = require('../../db/pool');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess } = require('../../utils/response');

const router = express.Router();

const plansQuerySchema = z.object({
  kind: z.enum(['subscription', 'booking']).optional(),
});

router.get('/plans', validate({ query: plansQuerySchema }), async (req, res, next) => {
  try {
    const params = [];
    const where = ['is_active = true'];
    if (req.query.kind) {
      where.push('kind = $1');
      params.push(req.query.kind);
    }
    const { rows } = await pool.query(
      `SELECT * FROM plans WHERE ${where.join(' AND ')} ORDER BY kind ASC, price_paise ASC`,
      params
    );
    return sendSuccess(res, {
      plans: rows.map((p) => ({
        id: p.id,
        kind: p.kind,
        name: p.name,
        slug: p.slug,
        description: p.description,
        durationDays: p.duration_days,
        durationMonths: p.duration_months,
        pricePaise: p.price_paise,
        questionsPerDay: p.questions_per_day,
        benefits: p.benefits || [],
      })),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/subscriptions', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT s.*, p.name AS plan_name, p.slug AS plan_slug, p.questions_per_day, p.price_paise
       FROM subscriptions s
       JOIN plans p ON p.id = s.plan_id
       WHERE s.user_id = $1
       ORDER BY s.ends_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, {
      subscriptions: rows.map((s) => ({
        id: s.id,
        planId: s.plan_id,
        planName: s.plan_name,
        planSlug: s.plan_slug,
        questionsPerDay: s.questions_per_day,
        pricePaise: s.price_paise,
        startsAt: s.starts_at,
        endsAt: s.ends_at,
        status: s.status,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/bookings', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT b.*, p.name AS plan_name, p.slug AS plan_slug, p.price_paise
       FROM bookings b
       JOIN plans p ON p.id = b.plan_id
       WHERE b.user_id = $1
       ORDER BY b.starts_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, {
      bookings: rows.map((b) => ({
        id: b.id,
        planId: b.plan_id,
        planName: b.plan_name,
        planSlug: b.plan_slug,
        pricePaise: b.price_paise,
        startsAt: b.starts_at,
        endsAt: b.ends_at,
        status: b.status,
        notes: b.notes,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
