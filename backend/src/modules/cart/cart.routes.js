const express = require('express');
const { z } = require('zod');
const { pool } = require('../../db/pool');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess } = require('../../utils/response');
const { badRequest, notFound } = require('../../utils/errors');

const router = express.Router();

const productParamSchema = z.object({ productId: z.string().uuid('Invalid productId') });
const cartItemBodySchema = z.object({ quantity: z.coerce.number().int().min(0).max(50) });

async function fetchCart(userId) {
  const { rows } = await pool.query(
    `SELECT ci.quantity, p.id, p.name, p.slug, p.subtitle, p.price_paise, p.mrp_paise, p.stock, p.is_active,
            COALESCE((SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.position ASC LIMIT 1), NULL) AS image
     FROM cart_items ci
     JOIN products p ON p.id = ci.product_id
     WHERE ci.user_id = $1
     ORDER BY ci.updated_at DESC`,
    [userId]
  );
  const items = rows.map((r) => ({
    productId: r.id,
    name: r.name,
    slug: r.slug,
    subtitle: r.subtitle,
    pricePaise: r.price_paise,
    mrpPaise: r.mrp_paise,
    stock: r.stock,
    isActive: r.is_active,
    image: r.image,
    quantity: r.quantity,
    lineTotalPaise: r.price_paise * r.quantity,
  }));
  const subtotalPaise = items.reduce((sum, i) => sum + i.lineTotalPaise, 0);
  return { items, itemCount: items.reduce((s, i) => s + i.quantity, 0), subtotalPaise };
}

router.get('/cart', requireAuth, async (req, res, next) => {
  try {
    return sendSuccess(res, await fetchCart(req.user.id));
  } catch (err) {
    return next(err);
  }
});

router.put(
  '/cart/items/:productId',
  requireAuth,
  validate({ params: productParamSchema, body: cartItemBodySchema }),
  async (req, res, next) => {
    try {
      const { productId } = req.params;
      const { quantity } = req.body;

      if (quantity === 0) {
        await pool.query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [
          req.user.id,
          productId,
        ]);
        return sendSuccess(res, await fetchCart(req.user.id));
      }

      const prodRes = await pool.query(
        'SELECT id, stock, is_active FROM products WHERE id = $1 LIMIT 1',
        [productId]
      );
      const prod = prodRes.rows[0];
      if (!prod || !prod.is_active) {
        throw notFound('PRODUCT_NOT_FOUND', 'Product not found.');
      }
      if (prod.stock < quantity) {
        throw badRequest('INSUFFICIENT_STOCK', `Only ${prod.stock} left in stock.`);
      }

      await pool.query(
        `INSERT INTO cart_items (user_id, product_id, quantity, updated_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (user_id, product_id)
         DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = now()`,
        [req.user.id, productId, quantity]
      );
      return sendSuccess(res, await fetchCart(req.user.id));
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/cart/items/:productId',
  requireAuth,
  validate({ params: productParamSchema }),
  async (req, res, next) => {
    try {
      await pool.query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [
        req.user.id,
        req.params.productId,
      ]);
      return sendSuccess(res, await fetchCart(req.user.id));
    } catch (err) {
      return next(err);
    }
  }
);

async function fetchWishlist(userId) {
  const { rows } = await pool.query(
    `SELECT p.id, p.name, p.slug, p.subtitle, p.price_paise, p.mrp_paise, p.stock, p.tag,
            COALESCE((SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.position ASC LIMIT 1), NULL) AS image,
            wi.created_at
     FROM wishlist_items wi
     JOIN products p ON p.id = wi.product_id
     WHERE wi.user_id = $1 AND p.is_active = true
     ORDER BY wi.created_at DESC`,
    [userId]
  );
  return {
    items: rows.map((r) => ({
      productId: r.id,
      name: r.name,
      slug: r.slug,
      subtitle: r.subtitle,
      pricePaise: r.price_paise,
      mrpPaise: r.mrp_paise,
      stock: r.stock,
      tag: r.tag,
      image: r.image,
      addedAt: r.created_at,
    })),
  };
}

router.get('/wishlist', requireAuth, async (req, res, next) => {
  try {
    return sendSuccess(res, await fetchWishlist(req.user.id));
  } catch (err) {
    return next(err);
  }
});

router.put(
  '/wishlist/:productId',
  requireAuth,
  validate({ params: productParamSchema }),
  async (req, res, next) => {
    try {
      const prodRes = await pool.query('SELECT id FROM products WHERE id = $1 AND is_active = true', [
        req.params.productId,
      ]);
      if (!prodRes.rows[0]) throw notFound('PRODUCT_NOT_FOUND', 'Product not found.');

      await pool.query(
        `INSERT INTO wishlist_items (user_id, product_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [req.user.id, req.params.productId]
      );
      return sendSuccess(res, await fetchWishlist(req.user.id));
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/wishlist/:productId',
  requireAuth,
  validate({ params: productParamSchema }),
  async (req, res, next) => {
    try {
      await pool.query('DELETE FROM wishlist_items WHERE user_id = $1 AND product_id = $2', [
        req.user.id,
        req.params.productId,
      ]);
      return sendSuccess(res, await fetchWishlist(req.user.id));
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
