const { z } = require('zod');
const { emailSchema, phoneSchema, birthProfileSchema } = require('../auth/auth.schema');

const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid ID format'),
});

const updateMeSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    email: emailSchema.optional(),
    phone: phoneSchema.optional(),
    language: z.enum(['en', 'hi', 'sa', 'bn', 'mr', 'te', 'ta', 'gu', 'ur', 'kn', 'or', 'ml', 'pa']).optional(),
    rememberDevice: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

const verifyEmailSchema = z
  .object({
    code: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code').optional(),
  })
  .optional()
  .default({});

const createAddressSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: phoneSchema,
  line1: z.string().trim().min(1).max(250),
  line2: z.string().trim().max(250).nullable().optional(),
  city: z.string().trim().min(1).max(120),
  state: z.string().trim().min(1).max(120),
  pincode: z.string().trim().regex(/^\d{4,10}$/, 'Enter a valid pincode'),
  isDefault: z.boolean().optional().default(false),
});

const updateAddressSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: phoneSchema.optional(),
    line1: z.string().trim().min(1).max(250).optional(),
    line2: z.string().trim().max(250).nullable().optional(),
    city: z.string().trim().min(1).max(120).optional(),
    state: z.string().trim().min(1).max(120).optional(),
    pincode: z.string().trim().regex(/^\d{4,10}$/, 'Enter a valid pincode').optional(),
    isDefault: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

module.exports = {
  uuidParamSchema,
  updateMeSchema,
  verifyEmailSchema,
  birthProfileSchema,
  createAddressSchema,
  updateAddressSchema,
};
