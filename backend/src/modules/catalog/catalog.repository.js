async function listCategories(db) {
  const { rows } = await db.query(
    `SELECT c.*, (SELECT count(*)::int FROM products p WHERE p.category_id = c.id AND p.is_active = true) AS product_count
     FROM categories c
     ORDER BY c.name ASC`
  );
  return rows;
}

async function listProducts(db, { category, q, minPricePaise, maxPricePaise, sort, limit, offset }) {
  const where = ['p.is_active = true'];
  const params = [];
  let idx = 1;

  if (category) {
    where.push(`c.slug = $${idx++}`);
    params.push(category);
  }
  if (q) {
    where.push(`(p.name ILIKE $${idx} OR p.description ILIKE $${idx} OR p.subtitle ILIKE $${idx})`);
    params.push(`%${q}%`);
    idx += 1;
  }
  if (minPricePaise !== undefined) {
    where.push(`p.price_paise >= $${idx++}`);
    params.push(minPricePaise);
  }
  if (maxPricePaise !== undefined) {
    where.push(`p.price_paise <= $${idx++}`);
    params.push(maxPricePaise);
  }

  const orderMap = {
    newest: 'p.created_at DESC',
    price_asc: 'p.price_paise ASC',
    price_desc: 'p.price_paise DESC',
    name_asc: 'p.name ASC',
  };
  const orderSql = orderMap[sort] || orderMap.newest;
  const whereSql = `WHERE ${where.join(' AND ')}`;

  const countRes = await db.query(
    `SELECT count(*)::int AS total
     FROM products p
     JOIN categories c ON c.id = p.category_id
     ${whereSql}`,
    params
  );

  const listRes = await db.query(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug,
            COALESCE((
              SELECT json_agg(pi.url ORDER BY pi.position ASC)
              FROM product_images pi WHERE pi.product_id = p.id
            ), '[]'::json) AS images,
            COALESCE((
              SELECT round(avg(r.rating)::numeric, 1) FROM reviews r WHERE r.product_id = p.id
            ), 0) AS avg_rating,
            (SELECT count(*)::int FROM reviews r WHERE r.product_id = p.id) AS review_count
     FROM products p
     JOIN categories c ON c.id = p.category_id
     ${whereSql}
     ORDER BY ${orderSql}
     LIMIT $${idx++} OFFSET $${idx++}`,
    [...params, limit, offset]
  );

  return { total: countRes.rows[0].total, rows: listRes.rows };
}

async function getProductBySlug(db, slug) {
  const { rows } = await db.query(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug,
            COALESCE((
              SELECT json_agg(pi.url ORDER BY pi.position ASC)
              FROM product_images pi WHERE pi.product_id = p.id
            ), '[]'::json) AS images,
            COALESCE((
              SELECT round(avg(r.rating)::numeric, 1) FROM reviews r WHERE r.product_id = p.id
            ), 0) AS avg_rating,
            (SELECT count(*)::int FROM reviews r WHERE r.product_id = p.id) AS review_count
     FROM products p
     JOIN categories c ON c.id = p.category_id
     WHERE p.slug = $1 AND p.is_active = true
     LIMIT 1`,
    [slug]
  );
  return rows[0] || null;
}

async function listProductReviews(db, productId) {
  const { rows } = await db.query(
    `SELECT r.id, r.rating, r.comment, r.created_at, u.name AS reviewer_name
     FROM reviews r
     JOIN users u ON u.id = r.user_id
     WHERE r.product_id = $1
     ORDER BY r.created_at DESC`,
    [productId]
  );
  return rows;
}

async function hasPurchasedProduct(db, userId, productId) {
  const { rows } = await db.query(
    `SELECT 1
     FROM orders o
     JOIN order_items oi ON oi.order_id = o.id
     WHERE o.user_id = $1
       AND oi.product_id = $2
       AND o.status IN ('paid', 'processing', 'shipped', 'delivered', 'completed')
     LIMIT 1`,
    [userId, productId]
  );
  return Boolean(rows[0]);
}

async function upsertReview(db, { userId, productId, rating, comment }) {
  const { rows } = await db.query(
    `INSERT INTO reviews (user_id, product_id, rating, comment)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (user_id, product_id)
     DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment
     RETURNING *`,
    [userId, productId, rating, comment || null]
  );
  return rows[0];
}

async function pickRecommendedProducts(db, { topic = null, rashi = null, nakshatra = null, limit = 3 }) {
  const { rows } = await db.query(
    `SELECT DISTINCT ON (p.id)
            p.id, p.name, p.slug, p.subtitle, p.price_paise, p.mrp_paise, p.stock, p.tag,
            rr.priority,
            COALESCE((
              SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.position ASC LIMIT 1
            ), NULL) AS image
     FROM recommendation_rules rr
     JOIN products p ON p.id = rr.product_id
     WHERE rr.is_active = true
       AND p.is_active = true
       AND p.stock > 0
       AND (rr.topic IS NULL OR lower(rr.topic) = lower($1))
       AND (rr.rashi IS NULL OR lower(rr.rashi) = lower($2))
       AND (rr.nakshatra IS NULL OR lower(rr.nakshatra) = lower($3))
     ORDER BY p.id, rr.priority DESC
     LIMIT $4`,
    [topic, rashi, nakshatra, limit]
  );
  return rows;
}

async function recordRecommendationEvents(db, { userId, productIds, messageId = null }) {
  if (!productIds.length) return;
  for (const productId of productIds) {
    await db.query(
      `INSERT INTO recommendation_events (user_id, product_id, message_id)
       VALUES ($1, $2, $3)`,
      [userId, productId, messageId]
    );
  }
}

module.exports = {
  listCategories,
  listProducts,
  getProductBySlug,
  listProductReviews,
  hasPurchasedProduct,
  upsertReview,
  pickRecommendedProducts,
  recordRecommendationEvents,
};
