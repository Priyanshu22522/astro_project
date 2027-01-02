const { z } = require('zod');

const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  role: z.enum(['customer', 'pandit', 'admin', 'staff']).optional(),
  status: z.enum(['active', 'blocked', 'deleted']).optional(),
  q: z.string().trim().max(120).optional(),
});

const updateUserSchema = z
  .object({
    role: z.enum(['customer', 'pandit', 'admin', 'staff']).optional(),
    status: z.enum(['active', 'blocked', 'deleted']).optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((data) => data.role !== undefined || data.status !== undefined, {
    message: 'Provide role or status to update',
  });

const userIdParamSchema = z.object({
  id: z.string().uuid('Invalid user ID'),
});

const panditVerifySchema = z.object({
  verificationStatus: z.enum(['pending', 'approved', 'rejected', 'suspended']),
  rejectionReason: z.string().trim().max(1000).optional().nullable(),
  adminNotes: z.string().trim().max(1000).optional().nullable(),
  docsRequested: z.boolean().optional(),
  docsRequestNote: z.string().trim().max(1000).optional().nullable(),
});

const walletAdjustSchema = z.object({
  type: z.enum(['credit', 'debit']),
  tokens: z.coerce.number().int().min(1).max(1000000),
  reason: z.string().trim().min(5, 'A mandatory reason (min 5 characters) is required').max(500),
});

const disputeUpdateSchema = z.object({
  disputeStatus: z.enum(['none', 'open', 'investigating', 'resolved']),
  disputeNotes: z.string().trim().max(1000).optional().nullable(),
});

module.exports = {
  listUsersQuerySchema,
  updateUserSchema,
  userIdParamSchema,
  panditVerifySchema,
  walletAdjustSchema,
  disputeUpdateSchema,
};
