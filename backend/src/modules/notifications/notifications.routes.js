const express = require('express');
const { z } = require('zod');
const { pool } = require('../../db/pool');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess } = require('../../utils/response');
const { notFound } = require('../../utils/errors');

const router = express.Router();

const idParam = z.object({ id: z.string().uuid('Invalid notification ID') });

async function createNotification(db, { userId, type = 'info', title, message, link = null, metadata = {} }) {
  if (!userId) return null;
  const { rows } = await db.query(
    `INSERT INTO notifications (user_id, type, title, message, link, metadata)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)
     RETURNING *`,
    [userId, type, title, message, link, JSON.stringify(metadata || {})]
  );
  return rows[0] || null;
}

router.get('/notifications', requireAuth, async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit || 30), 1), 100);
    const [listRes, countRes] = await Promise.all([
      pool.query(
        `SELECT id, type, title, message, link, metadata, is_read, read_at, created_at
         FROM notifications
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2`,
        [req.user.id, limit]
      ),
      pool.query(
        `SELECT count(*)::int AS unread_count
         FROM notifications
         WHERE user_id = $1 AND is_read = false`,
        [req.user.id]
      ),
    ]);

    return sendSuccess(res, {
      notifications: listRes.rows.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        link: n.link,
        metadata: n.metadata || {},
        isRead: Boolean(n.is_read),
        readAt: n.read_at,
        createdAt: n.created_at,
      })),
      unreadCount: countRes.rows[0]?.unread_count ?? 0,
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/notifications/read-all', requireAuth, async (req, res, next) => {
  try {
    await pool.query(
      `UPDATE notifications
       SET is_read = true, read_at = now()
       WHERE user_id = $1 AND is_read = false`,
      [req.user.id]
    );
    return sendSuccess(res, { markedAllRead: true });
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/notifications/:id/read',
  requireAuth,
  validate({ params: idParam }),
  async (req, res, next) => {
    try {
      const { rows } = await pool.query(
        `UPDATE notifications
         SET is_read = true, read_at = COALESCE(read_at, now())
         WHERE id = $1 AND user_id = $2
         RETURNING id, is_read, read_at`,
        [req.params.id, req.user.id]
      );
      if (!rows[0]) throw notFound('NOTIFICATION_NOT_FOUND', 'Notification not found.');
      return sendSuccess(res, { notification: rows[0] });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = { router, createNotification };
