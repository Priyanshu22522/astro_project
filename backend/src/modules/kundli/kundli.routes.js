const express = require('express');
const { z } = require('zod');
const { pool, withTransaction } = require('../../db/pool');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess, sendCreated } = require('../../utils/response');
const { AppError, notFound, tooManyRequests } = require('../../utils/errors');
const { searchPlaces } = require('../../integrations/geocode');
const { generateAstrologyReply } = require('../../integrations/ai');
const { recommendForMessage } = require('../catalog/catalog.service');

const router = express.Router();

const placesQuerySchema = z.object({ q: z.string().trim().min(2).max(120) });
const createConversationSchema = z.object({
  kundliId: z.string().uuid('Invalid kundliId'),
  title: z.string().trim().max(120).optional(),
});
const convIdParamSchema = z.object({ id: z.string().uuid('Invalid conversation ID') });
const messageBodySchema = z.object({
  content: z.string().trim().min(1).max(1000).optional(),
  message: z.string().trim().min(1).max(1000).optional(),
  topic: z.string().trim().max(60).optional(),
  language: z.enum(['en', 'hi', 'sa', 'bn', 'mr', 'te', 'ta', 'gu', 'ur', 'kn', 'or', 'ml', 'pa']).optional().default('en'),
  clientMessageId: z.string().uuid('Invalid clientMessageId').optional(),
}).refine((d) => Boolean(d.content || d.message), {
  message: 'Provide content or message',
});

async function getDailyQuestionLimit(db, userId) {
  const subRes = await db.query(
    `SELECT p.questions_per_day
     FROM subscriptions s
     JOIN plans p ON p.id = s.plan_id
     WHERE s.user_id = $1 AND s.status = 'active' AND s.ends_at > now()
     ORDER BY COALESCE(p.questions_per_day, 0) DESC, s.ends_at DESC
     LIMIT 1`,
    [userId]
  );
  if (subRes.rows[0]?.questions_per_day != null) {
    return Number(subRes.rows[0].questions_per_day);
  }
  const settingRes = await db.query(
    `SELECT value FROM settings WHERE key = 'free_questions_per_day' LIMIT 1`
  );
  return Number(settingRes.rows[0]?.value ?? 1);
}

// Race-safe daily quota reservation (Blueprint Section 7.3)
async function reserveDailyQuestion(db, userId, limit) {
  if (limit < 1) return false;
  const { rows } = await db.query(
    `INSERT INTO daily_usage (user_id, usage_date, used)
     VALUES ($1, (now() AT TIME ZONE 'Asia/Kolkata')::date, 1)
     ON CONFLICT (user_id, usage_date)
     DO UPDATE SET used = daily_usage.used + 1
       WHERE daily_usage.used < $2
     RETURNING used, usage_date::text`,
    [userId, limit]
  );
  return rows[0] || false;
}

async function releaseDailyQuestion(db, userId, usageDate) {
  await db.query(
    `UPDATE daily_usage
     SET used = GREATEST(0, used - 1)
     WHERE user_id = $1 AND usage_date = $2::date`,
    [userId, usageDate]
  );
}

function detectTopic(text = '') {
  const lower = text.toLowerCase();
  if (/career|job|work|promotion|business/.test(lower)) return 'career';
  if (/marriage|love|relationship|partner/.test(lower)) return 'marriage';
  if (/health|stress|sleep|calm|peace/.test(lower)) return 'calm';
  if (/money|finance|wealth/.test(lower)) return 'finance';
  if (/home|family|house/.test(lower)) return 'home';
  return null;
}

router.get('/places', requireAuth, validate({ query: placesQuerySchema }), async (req, res, next) => {
  try {
    const places = await searchPlaces(req.query.q);
    return sendSuccess(res, { places });
  } catch (err) {
    return next(err);
  }
});

router.get('/kundli/me', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT * FROM kundlis WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
      [req.user.id]
    );
    return sendSuccess(res, { kundli: rows[0] || null });
  } catch (err) {
    return next(err);
  }
});

router.get('/horoscope/daily', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT rashi, nakshatra, is_sample FROM kundlis WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
      [req.user.id]
    );
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    return sendSuccess(res, {
      date: today,
      rashi: rows[0]?.rashi || null,
      nakshatra: rows[0]?.nakshatra || null,
      isSample: rows[0] ? Boolean(rows[0].is_sample) : true,
      guidance:
        'Connect an astrology provider (ASTRO_API_URL & ASTRO_API_KEY) to serve live daily transit predictions. Today is a good day for steady, unhurried reflection.',
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/chat/quota', requireAuth, async (req, res, next) => {
  try {
    const limit = await getDailyQuestionLimit(pool, req.user.id);
    const usageRes = await pool.query(
      `SELECT used, usage_date::text
       FROM daily_usage
       WHERE user_id = $1 AND usage_date = (now() AT TIME ZONE 'Asia/Kolkata')::date`,
      [req.user.id]
    );
    const used = Number(usageRes.rows[0]?.used || 0);
    return sendSuccess(res, {
      limit,
      used,
      remaining: Math.max(0, limit - used),
      timezone: 'Asia/Kolkata',
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/conversations', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.*, k.person_name, k.rashi, k.nakshatra
       FROM conversations c
       JOIN kundlis k ON k.id = c.kundli_id
       WHERE c.user_id = $1
       ORDER BY c.created_at DESC`,
      [req.user.id]
    );
    return sendSuccess(res, { conversations: rows });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/conversations',
  requireAuth,
  validate({ body: createConversationSchema }),
  async (req, res, next) => {
    try {
      const kRes = await pool.query(
        'SELECT id, person_name FROM kundlis WHERE id = $1 AND user_id = $2 LIMIT 1',
        [req.body.kundliId, req.user.id]
      );
      if (!kRes.rows[0]) throw notFound('KUNDLI_NOT_FOUND', 'Kundli not found.');

      const { rows } = await pool.query(
        `INSERT INTO conversations (user_id, kundli_id, title)
         VALUES ($1, $2, $3)
         RETURNING *`,
        [req.user.id, req.body.kundliId, req.body.title || `${kRes.rows[0].person_name} Reading`]
      );
      return sendCreated(res, { conversation: rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/conversations/:id/messages',
  requireAuth,
  validate({ params: convIdParamSchema }),
  async (req, res, next) => {
    try {
      const convRes = await pool.query(
        'SELECT * FROM conversations WHERE id = $1 AND user_id = $2 LIMIT 1',
        [req.params.id, req.user.id]
      );
      if (!convRes.rows[0]) throw notFound('CONVERSATION_NOT_FOUND', 'Conversation not found.');

      const msgRes = await pool.query(
        `SELECT id, conversation_id, kundli_id, role, content, client_message_id, provider, created_at
         FROM messages
         WHERE conversation_id = $1
         ORDER BY created_at ASC`,
        [req.params.id]
      );
      return sendSuccess(res, { conversation: convRes.rows[0], messages: msgRes.rows });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/conversations/:id/messages',
  requireAuth,
  validate({ params: convIdParamSchema, body: messageBodySchema }),
  async (req, res, next) => {
    try {
      const conversationId = req.params.id;
      const text = (req.body.content || req.body.message).trim();
      const clientMessageId = req.body.clientMessageId || null;

      // 1. Validate ownership, idempotency, and reserve daily quota atomically
      const reserved = await withTransaction(async (client) => {
        const convRes = await client.query(
          `SELECT c.*, k.person_name, k.dob, k.birth_time, k.place, k.rashi, k.nakshatra, k.is_sample
           FROM conversations c
           JOIN kundlis k ON k.id = c.kundli_id
           WHERE c.id = $1 AND c.user_id = $2
           LIMIT 1`,
          [conversationId, req.user.id]
        );
        const conv = convRes.rows[0];
        if (!conv) throw notFound('CONVERSATION_NOT_FOUND', 'Conversation not found.');

        if (clientMessageId) {
          const dup = await client.query(
            `SELECT * FROM messages WHERE kundli_id = $1 AND client_message_id = $2 LIMIT 1`,
            [conv.kundli_id, clientMessageId]
          );
          if (dup.rows[0]) {
            const replyRes = await client.query(
              `SELECT * FROM messages
               WHERE conversation_id = $1 AND role = 'assistant' AND created_at >= $2
               ORDER BY created_at ASC LIMIT 1`,
              [conversationId, dup.rows[0].created_at]
            );
            return { duplicate: true, userMessage: dup.rows[0], assistantMessage: replyRes.rows[0] || null };
          }
        }

        const limit = await getDailyQuestionLimit(client, req.user.id);
        const slot = await reserveDailyQuestion(client, req.user.id, limit);
        if (!slot) {
          throw tooManyRequests('DAILY_LIMIT_REACHED', `Daily question limit reached (${limit}/day).`);
        }

        const histRes = await client.query(
          `SELECT role, content FROM messages
           WHERE conversation_id = $1 ORDER BY created_at ASC LIMIT 10`,
          [conversationId]
        );
        const userMsgRes = await client.query(
          `INSERT INTO messages (conversation_id, kundli_id, user_id, role, content, client_message_id)
           VALUES ($1, $2, $3, 'user', $4, $5)
           RETURNING *`,
          [conversationId, conv.kundli_id, req.user.id, text, clientMessageId]
        );

        return {
          duplicate: false,
          conv,
          limit,
          slot,
          history: histRes.rows,
          userMessage: userMsgRes.rows[0],
        };
      });

      if (reserved.duplicate) {
        return sendSuccess(res, {
          userMessage: reserved.userMessage,
          assistantMessage: reserved.assistantMessage,
          reused: true,
        });
      }

      // 2. Call AI outside DB transaction; refund quota on failure
      let aiResult;
      try {
        aiResult = await generateAstrologyReply({
          kundli: reserved.conv,
          history: reserved.history,
          message: text,
          language: req.body.language || 'en',
        });
      } catch (err) {
        await releaseDailyQuestion(pool, req.user.id, reserved.slot.usage_date).catch(() => {});
        await pool.query('DELETE FROM messages WHERE id = $1', [reserved.userMessage.id]).catch(() => {});
        throw new AppError(err.status || 502, err.code || 'AI_ERROR', err.message);
      }

      const assistantRes = await pool.query(
        `INSERT INTO messages (conversation_id, kundli_id, user_id, role, content, provider, tokens_used)
         VALUES ($1, $2, $3, 'assistant', $4, $5, $6)
         RETURNING *`,
        [
          conversationId,
          reserved.conv.kundli_id,
          req.user.id,
          aiResult.reply,
          aiResult.provider,
          aiResult.tokensUsed,
        ]
      );
      const assistantMessage = assistantRes.rows[0];

      // 3. Server-picked product recommendations (never invented by AI)
      const topic = req.body.topic || detectTopic(text);
      const recommendations = await recommendForMessage({
        userId: req.user.id,
        topic,
        rashi: reserved.conv.rashi,
        nakshatra: reserved.conv.nakshatra,
        messageId: assistantMessage.id,
      });

      return sendSuccess(res, {
        userMessage: reserved.userMessage,
        assistantMessage,
        recommendations,
        quota: {
          limit: reserved.limit,
          used: reserved.slot.used,
          remaining: Math.max(0, reserved.limit - reserved.slot.used),
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = {
  router,
  getDailyQuestionLimit,
  reserveDailyQuestion,
  releaseDailyQuestion,
};
