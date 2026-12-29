const express = require('express');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess, sendCreated } = require('../../utils/response');
const schema = require('./catalog.schema');
const service = require('./catalog.service');

const router = express.Router();

router.get('/categories', async (_req, res, next) => {
  try {
    return sendSuccess(res, await service.listCategories());
  } catch (err) {
    return next(err);
  }
});

router.get('/products', validate({ query: schema.productListQuerySchema }), async (req, res, next) => {
  try {
    const { products, meta } = await service.listProducts(req.query);
    return sendSuccess(res, { products }, meta);
  } catch (err) {
    return next(err);
  }
});

router.get('/products/:slug', async (req, res, next) => {
  try {
    return sendSuccess(res, await service.getProductBySlug(req.params.slug));
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/products/:id/reviews',
  requireAuth,
  validate({ params: schema.productIdParamSchema, body: schema.createReviewSchema }),
  async (req, res, next) => {
    try {
      return sendCreated(res, await service.addReview(req.user.id, req.params.id, req.body));
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
