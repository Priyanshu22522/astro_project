const express = require('express');
const { requireAuth } = require('../../middleware/auth');
const { validate } = require('../../middleware/validate');
const schema = require('./users.schema');
const controller = require('./users.controller');

const router = express.Router();

router.use(requireAuth);

router.get('/', controller.getMe);
router.patch('/', validate({ body: schema.updateMeSchema }), controller.updateMe);
router.post('/email/verify', validate({ body: schema.verifyEmailSchema }), controller.verifyEmail);

router.get('/birth-profile', controller.getBirthProfile);
router.put(
  '/birth-profile',
  validate({ body: schema.birthProfileSchema }),
  controller.putBirthProfile
);

router.get('/addresses', controller.listAddresses);
router.post('/addresses', validate({ body: schema.createAddressSchema }), controller.createAddress);
router.patch(
  '/addresses/:id',
  validate({ params: schema.uuidParamSchema, body: schema.updateAddressSchema }),
  controller.updateAddress
);
router.delete(
  '/addresses/:id',
  validate({ params: schema.uuidParamSchema }),
  controller.deleteAddress
);

router.get('/dashboard', controller.getDashboard);

module.exports = router;
