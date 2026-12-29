const { pool } = require('../../db/pool');
const { forbidden, notFound } = require('../../utils/errors');
const { parsePagination, buildMeta } = require('../../utils/pagination');
const repo = require('./catalog.repository');

function formatProduct(row) {
  if (!row) return null;
  const images = Array.isArray(row.images) ? row.images : [];
  return {
    id: row.id,
    categoryId: row.category_id,
    categoryName: row.category_name,
    categorySlug: row.category_slug,
    name: row.name,
    slug: row.slug,
    subtitle: row.subtitle,
    detail: row.detail,
    description: row.description,
    tag: row.tag,
    pricePaise: row.price_paise,
    mrpPaise: row.mrp_paise,
    stock: row.stock,
    isActive: row.is_active,
    image: images[0] || null,
    images,
    avgRating: Number(row.avg_rating || 0),
    reviewCount: Number(row.review_count || 0),
    createdAt: row.created_at,
  };
}

async function listCategories() {
  const rows = await repo.listCategories(pool);
  return {
    categories: rows.map((c) => ({
      id: c.id,
      parentId: c.parent_id,
      name: c.name,
      slug: c.slug,
      productCount: c.product_count,
    })),
  };
}

async function listProducts(query) {
  const { page, limit, offset } = parsePagination(query);
  const { total, rows } = await repo.listProducts(pool, { ...query, limit, offset });
  return {
    products: rows.map(formatProduct),
    meta: buildMeta(page, limit, total),
  };
}

async function getProductBySlug(slug) {
  const product = await repo.getProductBySlug(pool, slug);
  if (!product) throw notFound('PRODUCT_NOT_FOUND', 'Product not found.');
  const reviews = await repo.listProductReviews(pool, product.id);
  return {
    product: formatProduct(product),
    reviews: reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      reviewerName: r.reviewer_name || 'Verified Buyer',
      createdAt: r.created_at,
    })),
  };
}

async function addReview(userId, productId, { rating, comment }) {
  const prodRes = await pool.query('SELECT id FROM products WHERE id = $1 LIMIT 1', [productId]);
  if (!prodRes.rows[0]) throw notFound('PRODUCT_NOT_FOUND', 'Product not found.');

  const verifiedBuyer = await repo.hasPurchasedProduct(pool, userId, productId);
  if (!verifiedBuyer) {
    throw forbidden('VERIFIED_BUYER_ONLY', 'Only verified buyers can review this product.');
  }

  const review = await repo.upsertReview(pool, { userId, productId, rating, comment });
  return {
    review: {
      id: review.id,
      productId: review.product_id,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.created_at,
    },
  };
}

async function recommendForMessage({ userId, topic = null, rashi = null, nakshatra = null, messageId = null }) {
  const items = await repo.pickRecommendedProducts(pool, { topic, rashi, nakshatra, limit: 3 });
  if (items.length > 0 && userId) {
    await repo.recordRecommendationEvents(pool, {
      userId,
      productIds: items.map((i) => i.id),
      messageId,
    });
  }
  return items.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    subtitle: p.subtitle,
    pricePaise: p.price_paise,
    mrpPaise: p.mrp_paise,
    tag: p.tag,
    image: p.image,
  }));
}

module.exports = {
  listCategories,
  listProducts,
  getProductBySlug,
  addReview,
  recommendForMessage,
  formatProduct,
};
