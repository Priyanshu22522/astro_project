const express = require('express');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const schema = require('./chat.schema');
const controller = require('./chat.controller');

const router = express.Router();

// Every route mounted on this router requires authentication.
// Mount public routes ABOVE this router in app.js.
router.use(requireAuth);

router.get('/usage', controller.getUsage);

router.get('/kundli', controller.listKundlis);
router.post('/kundli', validate({ body: schema.createKundliSchema }), controller.createKundli);

router.post('/chat', validate({ body: schema.sendMessageSchema }), controller.sendMessage);
router.get(
  '/chat/:kundliId',
  validate({ params: schema.kundliIdParamSchema }),
  controller.getChatHistory
);

module.exports = router;
