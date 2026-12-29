const { z } = require('zod');

const checkoutQuoteSchema = z.object({
  planId: z.string().uuid('Invalid planId').optional(),
  couponCode: z.string().trim().max(40).optional(),
  useWallet: z.boolean().optional().default(false),
  walletAmountPaise: z.coerce.number().int().min(0).optional(),
  addressId: z.string().uuid('Invalid addressId').optional(),
});

const createOrderSchema = checkoutQuoteSchema.extend({
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

const orderIdParamSchema = z.object({
  id: z.string().uuid('Invalid order ID'),
});

const orderListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = {
  checkoutQuoteSchema,
  createOrderSchema,
  orderIdParamSchema,
  orderListQuerySchema,
};
