const { z } = require('zod');

const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  role: z.enum(['customer', 'admin', 'staff']).optional(),
  status: z.enum(['active', 'blocked', 'deleted']).optional(),
  q: z.string().trim().max(120).optional(),
});

const updateUserSchema = z
  .object({
    role: z.enum(['customer', 'admin', 'staff']).optional(),
    status: z.enum(['active', 'blocked', 'deleted']).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide role or status to update',
  });

const userIdParamSchema = z.object({
  id: z.string().uuid('Invalid user ID'),
});

module.exports = { listUsersQuerySchema, updateUserSchema, userIdParamSchema };
