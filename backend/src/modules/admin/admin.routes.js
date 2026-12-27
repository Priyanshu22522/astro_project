const express = require('express');
const { pool, withTransaction } = require('../../db/pool');
const { requireAuth } = require('../../middleware/auth');
const { requireRole } = require('../../middleware/role');
const { validate } = require('../../middleware/validate');
const { sendSuccess } = require('../../utils/response');
const { notFound, badRequest } = require('../../utils/errors');
const { formatPublicUser } = require('../../utils/normalize');
const { revokeAllUserRefreshTokens, writeAuditLog } = require('../auth/auth.repository');
const schema = require('./admin.schema');

const router = express.Router();

router.use(requireAuth);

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
      const total = countRes.rows[0].total;

      const listRes = await pool.query(
        `SELECT * FROM users ${whereSql}
         ORDER BY created_at DESC
         LIMIT $${idx++} OFFSET $${idx++}`,
        [...params, limit, offset]
      );

      return sendSuccess(
        res,
        { users: listRes.rows.map(formatPublicUser) },
        { page, limit, total, totalPages: Math.ceil(total / limit) }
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
        if (!before) {
          throw notFound('USER_NOT_FOUND', 'User not found.');
        }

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

module.exports = router;
