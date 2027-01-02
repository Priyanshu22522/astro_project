const express = require('express');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const schema = require('./chat.schema');
const controller = require('./chat.controller');

const router = express.Router();

router.get('/usage', requireAuth, controller.getUsage);
router.get('/usage/history', requireAuth, controller.getUsageHistory);

router.get('/kundli', requireAuth, controller.listKundlis);
router.post('/kundli', requireAuth, validate({ body: schema.createKundliSchema }), controller.createKundli);

router.post('/chat', requireAuth, validate({ body: schema.sendMessageSchema }), controller.sendMessage);
router.get(
  '/chat/:kundliId',
  requireAuth,
  validate({ params: schema.kundliIdParamSchema }),
  controller.getChatHistory
);

module.exports = router;
