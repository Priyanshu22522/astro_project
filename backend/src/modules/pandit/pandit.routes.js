const express = require('express');
const { z } = require('zod');
const { env } = require('../../config/env');
const { pool, withTransaction } = require('../../db/pool');
const { requireAuth, requireRole } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { authLimiter } = require('../../middleware/rateLimit');
const { sendSuccess, sendCreated } = require('../../utils/response');
const { badRequest, conflict, notFound } = require('../../utils/errors');
const {
  hashPassword,
  generateReferralCode,
  signAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} = require('../../utils/crypto');
const { normalizeEmail, normalizePhone, formatPublicUser } = require('../../utils/normalize');
const { emailSchema, phoneSchema, passwordSchema } = require('../auth/auth.schema');
const authRepo = require('../auth/auth.repository');
const { createNotification } = require('../notifications/notifications.routes');

const router = express.Router();

const stringListSchema = z
  .union([z.array(z.string().trim().min(1).max(60)), z.string().trim()])
  .transform((val) => {
    if (Array.isArray(val)) return val.filter(Boolean);
    return val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  });

const docItemSchema = z.object({
  label: z.string().trim().min(1).max(120),
  url: z.string().trim().url('Provide a valid document URL').max(500),
});

const panditRegisterSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required').max(120),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  profilePicture: z.string().trim().max(500).optional().nullable(),
  experienceYears: z.coerce.number().int().min(0).max(80).default(0),
  qualifications: z.string().trim().max(1000).optional().nullable(),
  verificationDocuments: z.array(docItemSchema).max(10).optional().default([]),
  areasOfExpertise: stringListSchema.default([]),
  languagesKnown: stringListSchema.default([]),
  specializations: stringListSchema.default([]),
  bio: z.string().trim().min(10, 'Write a short professional bio (min 10 chars)').max(1500),
  consultationFeeInr: z.coerce.number().min(0).max(100000).default(499),
  language: z.enum(['en', 'hi', 'sa']).optional().default('en'),
});

const panditProfilePatchSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: phoneSchema.optional(),
  profilePicture: z.string().trim().max(500).optional().nullable(),
  experienceYears: z.coerce.number().int().min(0).max(80).optional(),
  qualifications: z.string().trim().max(1000).optional().nullable(),
  verificationDocuments: z.array(docItemSchema).max(10).optional(),
  areasOfExpertise: stringListSchema.optional(),
  languagesKnown: stringListSchema.optional(),
  specializations: stringListSchema.optional(),
  bio: z.string().trim().max(1500).optional(),
  consultationFeeInr: z.coerce.number().min(0).max(100000).optional(),
  isAvailable: z.boolean().optional(),
  availability: z
    .object({
      days: z.array(z.string().trim()).optional(),
      slots: z.array(z.string().trim()).optional(),
    })
    .optional(),
});

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  review: z.string().trim().max(1000).optional().nullable(),
});

const consultationCreateSchema = z.object({
  panditId: z.string().uuid('Invalid panditId'),
  kundliId: z.string().uuid('Invalid kundliId').optional().nullable(),
  topic: z.string().trim().min(3).max(160),
  notes: z.string().trim().max(1000).optional().nullable(),
  preferredDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
});

const consultationStatusSchema = z.object({
  status: z.enum(['accepted', 'rejected', 'completed']),
  panditNotes: z.string().trim().max(1000).optional().nullable(),
});

const withdrawalSchema = z.object({
  amountInr: z.coerce.number().min(100, 'Minimum withdrawal is ₹100').max(500000),
  payoutMethod: z.enum(['upi', 'bank']).default('upi'),
  payoutDetails: z.string().trim().min(4, 'Provide UPI ID or bank details').max(200),
});

function formatPanditRow(row) {
  return {
    id: row.user_id || row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    profilePicture: row.profile_picture || null,
    experienceYears: Number(row.experience_years || 0),
    qualifications: row.qualifications || '',
    verificationDocuments: Array.isArray(row.verification_documents) ? row.verification_documents : [],
    areasOfExpertise: row.areas_of_expertise || [],
    languagesKnown: row.languages_known || [],
    specializations: row.specializations || [],
    bio: row.bio || '',
    consultationFeePaise: Number(row.consultation_fee_paise || 0),
    consultationFeeInr: Number(row.consultation_fee_paise || 0) / 100,
    availability: row.availability || { days: [], slots: [] },
    isAvailable: Boolean(row.is_available),
    isVerified: Boolean(row.is_verified),
    verificationStatus: row.verification_status || (row.is_verified ? 'approved' : 'pending'),
    rejectionReason: row.rejection_reason || null,
    docsRequested: Boolean(row.docs_requested),
    docsRequestNote: row.docs_request_note || null,
    verifiedAt: row.verified_at || null,
    ratingAvg: Number(row.rating_avg || 0),
    ratingCount: Number(row.rating_count || 0),
    completedConsultations: row.completed_consultations != null ? Number(row.completed_consultations) : undefined,
  };
}

// 1. Public Pandit Registration
router.post(
  '/auth/pandit/register',
  authLimiter,
  validate({ body: panditRegisterSchema }),
  async (req, res, next) => {
    try {
      const input = req.body;
      const email = normalizeEmail(input.email);
      const phone = normalizePhone(input.phone);
      const passwordHash = await hashPassword(input.password);
      const feePaise = Math.round(Number(input.consultationFeeInr || 499) * 100);

      const result = await withTransaction(async (client) => {
        const existing = await authRepo.findUserByEmailOrPhone(client, { email, phone });
        if (existing) {
          throw conflict('USER_EXISTS', 'An account with this email or mobile number already exists.');
        }

        const referralCode = generateReferralCode(8);
        const user = await authRepo.createUser(client, {
          name: input.name,
          email,
          phone,
          passwordHash,
          role: 'pandit',
          language: input.language || 'en',
          referralCode,
        });

        const profileRes = await client.query(
          `INSERT INTO pandit_profiles (
             user_id, profile_picture, experience_years, qualifications, verification_documents,
             areas_of_expertise, languages_known, specializations, bio,
             consultation_fee_paise, verification_status, is_verified
           )
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10, 'pending', false)
           RETURNING *`,
          [
            user.id,
            input.profilePicture || null,
            input.experienceYears,
            input.qualifications || null,
            JSON.stringify(input.verificationDocuments || []),
            input.areasOfExpertise,
            input.languagesKnown,
            input.specializations,
            input.bio,
            feePaise,
          ]
        );

        await createNotification(client, {
          userId: user.id,
          type: 'pandit',
          title: 'Application submitted',
          message: 'Your Pandit profile is under review by our Admin team. You will be listed publicly once approved.',
          link: '/pandit',
        });

        const accessToken = signAccessToken(user);
        const rawRefreshToken = generateRefreshToken();
        const tokenHash = hashRefreshToken(rawRefreshToken);
        await authRepo.createRefreshToken(client, {
          userId: user.id,
          tokenHash,
          userAgent: req.get('user-agent') || null,
          ipAddress: req.ip || null,
          ttlDays: env.REFRESH_TOKEN_DAYS,
        });

        return {
          user,
          profile: profileRes.rows[0],
          accessToken,
          refreshToken: rawRefreshToken,
        };
      });

      res.cookie(env.REFRESH_COOKIE_NAME, result.refreshToken, {
        httpOnly: true,
        secure: env.cookieSecure,
        sameSite: env.cookieSameSite,
        path: '/api/v1/auth',
        maxAge: env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
      });

      return sendCreated(res, {
        user: formatPublicUser(result.user),
        panditProfile: formatPanditRow({ ...result.profile, ...result.user }),
        accessToken: result.accessToken,
        tokenType: 'Bearer',
        expiresIn: env.ACCESS_TOKEN_TTL,
        ...(env.ALLOW_BODY_REFRESH_TOKEN ? { refreshToken: result.refreshToken } : {}),
      });
    } catch (err) {
      return next(err);
    }
  }
);

// 2. Public Directory of APPROVED Pandits only (with search & filters)
router.get('/pandits', async (req, res, next) => {
  try {
    const where = [
      `u.role = 'pandit'`,
      `u.status = 'active'`,
      `pp.verification_status = 'approved'`,
    ];
    const params = [];
    let idx = 1;

    if (req.query.available !== 'false') {
      where.push(`pp.is_available = true`);
    }
    if (req.query.q && String(req.query.q).trim()) {
      where.push(`(u.name ILIKE $${idx} OR COALESCE(pp.bio, '') ILIKE $${idx})`);
      params.push(`%${String(req.query.q).trim()}%`);
      idx += 1;
    }
    if (req.query.expertise && String(req.query.expertise).trim()) {
      where.push(`EXISTS (SELECT 1 FROM unnest(pp.areas_of_expertise) AS ex WHERE ex ILIKE $${idx})`);
      params.push(`%${String(req.query.expertise).trim()}%`);
      idx += 1;
    }
    if (req.query.language && String(req.query.language).trim()) {
      where.push(`EXISTS (SELECT 1 FROM unnest(pp.languages_known) AS lg WHERE lg ILIKE $${idx})`);
      params.push(`%${String(req.query.language).trim()}%`);
      idx += 1;
    }
    if (req.query.minExp != null && req.query.minExp !== '') {
      where.push(`pp.experience_years >= $${idx++}`);
      params.push(Number(req.query.minExp) || 0);
    }
    if (req.query.maxFee != null && req.query.maxFee !== '') {
      where.push(`pp.consultation_fee_paise <= $${idx++}`);
      params.push(Math.round((Number(req.query.maxFee) || 0) * 100));
    }
    if (req.query.minRating != null && req.query.minRating !== '') {
      where.push(`pp.rating_avg >= $${idx++}`);
      params.push(Number(req.query.minRating) || 0);
    }

    const { rows } = await pool.query(
      `SELECT pp.*, u.name, u.status,
              (SELECT count(*)::int FROM consultations c WHERE c.pandit_id = pp.user_id AND c.status = 'completed') AS completed_consultations
       FROM pandit_profiles pp
       JOIN users u ON u.id = pp.user_id
       WHERE ${where.join(' AND ')}
       ORDER BY pp.rating_avg DESC, pp.experience_years DESC, u.name ASC`,
      params
    );
    return sendSuccess(res, {
      pandits: rows.map((r) => ({
        ...formatPanditRow(r),
        email: undefined,
        phone: undefined,
        verificationDocuments: undefined,
        adminNotes: undefined,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

// Public verified reviews for a specific approved Pandit
router.get('/pandits/:id/reviews', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.id, c.rating, c.review, c.reviewed_at, c.topic, u.name AS customer_name
       FROM consultations c
       JOIN users u ON u.id = c.user_id
       WHERE c.pandit_id = $1 AND c.status = 'completed' AND c.rating IS NOT NULL
       ORDER BY c.reviewed_at DESC NULLS LAST, c.updated_at DESC
       LIMIT 50`,
      [req.params.id]
    );
    return sendSuccess(res, { reviews: rows });
  } catch (err) {
    return next(err);
  }
});

// 3. Pandit Dashboard Overview (role: pandit only)
router.get('/pandit/dashboard', requireAuth, requireRole('pandit'), async (req, res, next) => {
  try {
    const [statsRes, profileRes, earningsRes] = await Promise.all([
      pool.query(
        `SELECT
           count(*)::int AS total_consultations,
           count(*) FILTER (WHERE status = 'pending')::int AS pending_consultations,
           count(*) FILTER (WHERE status = 'accepted')::int AS accepted_consultations,
           count(*) FILTER (WHERE status = 'completed')::int AS completed_consultations,
           COALESCE(sum(fee_paise) FILTER (WHERE status = 'completed'), 0)::bigint AS total_earnings_paise,
           COALESCE(sum(fee_paise) FILTER (WHERE status IN ('pending', 'accepted')), 0)::bigint AS pending_earnings_paise
         FROM consultations
         WHERE pandit_id = $1`,
        [req.user.id]
      ),
      pool.query(
        `SELECT pp.*, u.name, u.email, u.phone
         FROM pandit_profiles pp
         JOIN users u ON u.id = pp.user_id
         WHERE pp.user_id = $1`,
        [req.user.id]
      ),
      pool.query(
        `SELECT COALESCE(sum(amount_paise), 0)::bigint AS withdrawn_paise
         FROM pandit_withdrawals
         WHERE pandit_id = $1 AND status IN ('pending', 'paid')`,
        [req.user.id]
      ),
    ]);

    const s = statsRes.rows[0];
    const p = profileRes.rows[0];
    const totalEarningsPaise = Number(s.total_earnings_paise || 0);
    const withdrawnPaise = Number(earningsRes.rows[0]?.withdrawn_paise || 0);

    return sendSuccess(res, {
      profile: p ? formatPanditRow(p) : null,
      stats: {
        totalConsultations: s.total_consultations,
        pendingConsultations: s.pending_consultations,
        acceptedConsultations: s.accepted_consultations,
        completedConsultations: s.completed_consultations,
        totalEarningsPaise,
        pendingEarningsPaise: Number(s.pending_earnings_paise || 0),
        availableBalancePaise: Math.max(0, totalEarningsPaise - withdrawnPaise),
        withdrawnPaise,
        ratingAvg: Number(p?.rating_avg || 0),
        ratingCount: Number(p?.rating_count || 0),
      },
    });
  } catch (err) {
    return next(err);
  }
});

// 4. Pandit Profile Get / Update (role: pandit only)
router.get('/pandit/profile', requireAuth, requireRole('pandit'), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT pp.*, u.name, u.email, u.phone
       FROM pandit_profiles pp
       JOIN users u ON u.id = pp.user_id
       WHERE pp.user_id = $1`,
      [req.user.id]
    );
    if (!rows[0]) throw notFound('PANDIT_PROFILE_NOT_FOUND', 'Pandit profile not found.');
    return sendSuccess(res, { profile: formatPanditRow(rows[0]) });
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/pandit/profile',
  requireAuth,
  requireRole('pandit'),
  validate({ body: panditProfilePatchSchema }),
  async (req, res, next) => {
    try {
      const b = req.body;
      const updated = await withTransaction(async (client) => {
        if (b.name !== undefined || b.phone !== undefined) {
          const sets = [];
          const vals = [req.user.id];
          let idx = 2;
          if (b.name !== undefined) {
            sets.push(`name = $${idx++}`);
            vals.push(b.name);
          }
          if (b.phone !== undefined) {
            sets.push(`phone = $${idx++}`);
            vals.push(normalizePhone(b.phone));
          }
          await client.query(`UPDATE users SET ${sets.join(', ')} WHERE id = $1`, vals);
        }

        const pSets = [];
        const pVals = [req.user.id];
        let pIdx = 2;
        if (b.profilePicture !== undefined) {
          pSets.push(`profile_picture = $${pIdx++}`);
          pVals.push(b.profilePicture || null);
        }
        if (b.experienceYears !== undefined) {
          pSets.push(`experience_years = $${pIdx++}`);
          pVals.push(b.experienceYears);
        }
        if (b.qualifications !== undefined) {
          pSets.push(`qualifications = $${pIdx++}`);
          pVals.push(b.qualifications || null);
        }
        if (b.verificationDocuments !== undefined) {
          pSets.push(`verification_documents = $${pIdx++}::jsonb`);
          pVals.push(JSON.stringify(b.verificationDocuments));
        }
        if (b.areasOfExpertise !== undefined) {
          pSets.push(`areas_of_expertise = $${pIdx++}`);
          pVals.push(b.areasOfExpertise);
        }
        if (b.languagesKnown !== undefined) {
          pSets.push(`languages_known = $${pIdx++}`);
          pVals.push(b.languagesKnown);
        }
        if (b.specializations !== undefined) {
          pSets.push(`specializations = $${pIdx++}`);
          pVals.push(b.specializations);
        }
        if (b.bio !== undefined) {
          pSets.push(`bio = $${pIdx++}`);
          pVals.push(b.bio);
        }
        if (b.consultationFeeInr !== undefined) {
          pSets.push(`consultation_fee_paise = $${pIdx++}`);
          pVals.push(Math.round(b.consultationFeeInr * 100));
        }
        if (b.isAvailable !== undefined) {
          pSets.push(`is_available = $${pIdx++}`);
          pVals.push(b.isAvailable);
        }
        if (b.availability !== undefined) {
          pSets.push(`availability = $${pIdx++}::jsonb`);
          pVals.push(JSON.stringify(b.availability));
        }

        if (pSets.length > 0) {
          await client.query(
            `UPDATE pandit_profiles SET ${pSets.join(', ')} WHERE user_id = $1`,
            pVals
          );
        }

        const { rows } = await client.query(
          `SELECT pp.*, u.name, u.email, u.phone
           FROM pandit_profiles pp
           JOIN users u ON u.id = pp.user_id
           WHERE pp.user_id = $1`,
          [req.user.id]
        );
        return rows[0];
      });

      return sendSuccess(res, { profile: formatPanditRow(updated) });
    } catch (err) {
      return next(err);
    }
  }
);

// 5. Pandit Consultation Management (privacy-minimized: no customer email/phone exposed)
router.get('/pandit/consultations', requireAuth, requireRole('pandit'), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.id, c.kundli_id, c.topic, c.notes, c.preferred_date, c.fee_paise,
              c.status, c.payment_status, c.pandit_notes, c.rating, c.review, c.created_at,
              u.name AS customer_name,
              k.person_name AS kundli_name, k.dob, k.birth_time, k.place, k.rashi, k.nakshatra
       FROM consultations c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN kundlis k ON k.id = c.kundli_id
       WHERE c.pandit_id = $1
       ORDER BY
         CASE c.status WHEN 'pending' THEN 1 WHEN 'accepted' THEN 2 ELSE 3 END,
         c.created_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, { consultations: rows });
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/pandit/consultations/:id/status',
  requireAuth,
  requireRole('pandit'),
  validate({ body: consultationStatusSchema }),
  async (req, res, next) => {
    try {
      const { status, panditNotes } = req.body;
      const { rows } = await pool.query(
        `UPDATE consultations
         SET status = $3,
             pandit_notes = COALESCE($4, pandit_notes),
             payment_status = CASE WHEN $3 = 'completed' THEN 'paid' ELSE payment_status END
         WHERE id = $1 AND pandit_id = $2
         RETURNING *`,
        [req.params.id, req.user.id, status, panditNotes ?? null]
      );
      if (!rows[0]) throw notFound('CONSULTATION_NOT_FOUND', 'Consultation request not found.');
      await createNotification(pool, {
        userId: rows[0].user_id,
        type: 'consultation',
        title: `Consultation ${status}`,
        message: `Your consultation "${rows[0].topic}" was marked ${status} by your Pandit.`,
        link: '/account/bookings',
      }).catch(() => {});
      return sendSuccess(res, { consultation: rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

// 6. Pandit Earnings & Withdrawals
router.get('/pandit/earnings', requireAuth, requireRole('pandit'), async (req, res, next) => {
  try {
    const [txRes, wdRes, totalsRes] = await Promise.all([
      pool.query(
        `SELECT c.id, c.topic, c.fee_paise, c.status, c.payment_status, c.created_at, u.name AS customer_name
         FROM consultations c
         JOIN users u ON u.id = c.user_id
         WHERE c.pandit_id = $1
         ORDER BY c.created_at DESC`,
        [req.user.id]
      ),
      pool.query(
        `SELECT * FROM pandit_withdrawals
         WHERE pandit_id = $1
         ORDER BY created_at DESC`,
        [req.user.id]
      ),
      pool.query(
        `SELECT
           COALESCE((SELECT sum(fee_paise) FROM consultations WHERE pandit_id = $1 AND status = 'completed'), 0)::bigint AS earned_paise,
           COALESCE((SELECT sum(fee_paise) FROM consultations WHERE pandit_id = $1 AND status IN ('pending','accepted')), 0)::bigint AS pending_paise,
           COALESCE((SELECT sum(amount_paise) FROM pandit_withdrawals WHERE pandit_id = $1 AND status IN ('pending','paid')), 0)::bigint AS withdrawn_paise`,
        [req.user.id]
      ),
    ]);

    const t = totalsRes.rows[0];
    const earnedPaise = Number(t.earned_paise || 0);
    const withdrawnPaise = Number(t.withdrawn_paise || 0);

    return sendSuccess(res, {
      earnedPaise,
      pendingPaise: Number(t.pending_paise || 0),
      withdrawnPaise,
      availableBalancePaise: Math.max(0, earnedPaise - withdrawnPaise),
      transactions: txRes.rows,
      withdrawals: wdRes.rows,
    });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/pandit/withdrawals',
  requireAuth,
  requireRole('pandit'),
  validate({ body: withdrawalSchema }),
  async (req, res, next) => {
    try {
      const amountPaise = Math.round(req.body.amountInr * 100);
      const wd = await withTransaction(async (client) => {
        const tRes = await client.query(
          `SELECT
             COALESCE((SELECT sum(fee_paise) FROM consultations WHERE pandit_id = $1 AND status = 'completed'), 0)::bigint AS earned_paise,
             COALESCE((SELECT sum(amount_paise) FROM pandit_withdrawals WHERE pandit_id = $1 AND status IN ('pending','paid')), 0)::bigint AS withdrawn_paise`,
          [req.user.id]
        );
        const available = Number(tRes.rows[0].earned_paise) - Number(tRes.rows[0].withdrawn_paise);
        if (amountPaise > available) {
          throw badRequest('INSUFFICIENT_BALANCE', 'Withdrawal amount exceeds your available earnings.');
        }

        const { rows } = await client.query(
          `INSERT INTO pandit_withdrawals (pandit_id, amount_paise, payout_method, payout_details)
           VALUES ($1, $2, $3, $4)
           RETURNING *`,
          [req.user.id, amountPaise, req.body.payoutMethod, req.body.payoutDetails]
        );
        return rows[0];
      });

      return sendCreated(res, { withdrawal: wd });
    } catch (err) {
      return next(err);
    }
  }
);

// 7. Customer Consultation Requests
router.post(
  '/consultations',
  requireAuth,
  requireRole('customer'),
  validate({ body: consultationCreateSchema }),
  async (req, res, next) => {
    try {
      const pRes = await pool.query(
        `SELECT pp.consultation_fee_paise
         FROM pandit_profiles pp
         JOIN users u ON u.id = pp.user_id
         WHERE pp.user_id = $1 AND u.role = 'pandit' AND u.status = 'active'
           AND pp.verification_status = 'approved' AND pp.is_available = true`,
        [req.body.panditId]
      );
      if (!pRes.rows[0]) throw notFound('PANDIT_NOT_FOUND', 'Selected Pandit is not approved or available.');

      const { rows } = await pool.query(
        `INSERT INTO consultations (user_id, pandit_id, kundli_id, topic, notes, preferred_date, fee_paise)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          req.user.id,
          req.body.panditId,
          req.body.kundliId || null,
          req.body.topic,
          req.body.notes || null,
          req.body.preferredDate || null,
          pRes.rows[0].consultation_fee_paise,
        ]
      );
      await createNotification(pool, {
        userId: req.body.panditId,
        type: 'consultation',
        title: 'New consultation request',
        message: `A customer requested a consultation on "${req.body.topic}".`,
        link: '/pandit/consultations',
      }).catch(() => {});
      return sendCreated(res, { consultation: rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/consultations/me', requireAuth, requireRole('customer'), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.*, u.name AS pandit_name, pp.specializations, pp.experience_years, pp.profile_picture
       FROM consultations c
       JOIN users u ON u.id = c.pandit_id
       LEFT JOIN pandit_profiles pp ON pp.user_id = c.pandit_id
       WHERE c.user_id = $1
       ORDER BY c.created_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, { consultations: rows });
  } catch (err) {
    return next(err);
  }
});

// Submit a verified review after a completed consultation (no duplicate reviews)
router.post(
  '/consultations/:id/review',
  requireAuth,
  requireRole('customer'),
  validate({ body: reviewSchema }),
  async (req, res, next) => {
    try {
      const updated = await withTransaction(async (client) => {
        const cRes = await client.query(
          `SELECT * FROM consultations WHERE id = $1 AND user_id = $2 FOR UPDATE`,
          [req.params.id, req.user.id]
        );
        const c = cRes.rows[0];
        if (!c) throw notFound('CONSULTATION_NOT_FOUND', 'Consultation not found.');
        if (c.status !== 'completed') {
          throw badRequest('CONSULTATION_NOT_COMPLETED', 'You can only review completed consultations.');
        }
        if (c.rating != null) {
          throw conflict('ALREADY_REVIEWED', 'You have already submitted a review for this consultation.');
        }

        const updRes = await client.query(
          `UPDATE consultations
           SET rating = $2, review = $3, reviewed_at = now()
           WHERE id = $1
           RETURNING *`,
          [c.id, req.body.rating, req.body.review || null]
        );

        await client.query(
          `UPDATE pandit_profiles pp
           SET rating_avg = COALESCE(agg.avg_rating, 0),
               rating_count = COALESCE(agg.cnt, 0)
           FROM (
             SELECT ROUND(AVG(rating)::numeric, 2) AS avg_rating, count(*)::int AS cnt
             FROM consultations
             WHERE pandit_id = $1 AND status = 'completed' AND rating IS NOT NULL
           ) agg
           WHERE pp.user_id = $1`,
          [c.pandit_id]
        );

        return updRes.rows[0];
      });
      return sendSuccess(res, { consultation: updated });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
