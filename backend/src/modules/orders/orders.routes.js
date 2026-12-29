const express = require('express');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const { sendSuccess, sendCreated } = require('../../utils/response');
const schema = require('./orders.schema');
const service = require('./orders.service');

const router = express.Router();

router.post('/checkout/quote', requireAuth, validate({ body: schema.checkoutQuoteSchema }), async (req, res, next) => {
  try {
    return sendSuccess(res, await service.getCheckoutQuote(req.user.id, req.body));
  } catch (err) {
    return next(err);
  }
});

router.post('/orders', requireAuth, validate({ body: schema.createOrderSchema }), async (req, res, next) => {
  try {
    const key = req.get('Idempotency-Key') || req.body.idempotencyKey;
    const result = await service.createOrder(req.user.id, req.body, key);
    return result.reused ? sendSuccess(res, result) : sendCreated(res, result);
  } catch (err) {
    return next(err);
  }
});

router.get('/orders', requireAuth, validate({ query: schema.orderListQuerySchema }), async (req, res, next) => {
  try {
    const { orders, meta } = await service.listMyOrders(req.user.id, req.query);
    return sendSuccess(res, { orders }, meta);
  } catch (err) {
    return next(err);
  }
});

router.get('/orders/:id', requireAuth, validate({ params: schema.orderIdParamSchema }), async (req, res, next) => {
  try {
    return sendSuccess(res, await service.getMyOrderById(req.user.id, req.params.id));
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/orders/:id/cancel',
  requireAuth,
  validate({ params: schema.orderIdParamSchema }),
  async (req, res, next) => {
    try {
      return sendSuccess(res, await service.cancelMyOrder(req.user.id, req.params.id));
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
