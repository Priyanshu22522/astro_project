const { z } = require('zod');

const createKundliSchema = z
  .object({
    personName: z.string().trim().min(1).max(120).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    dob: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'dob must be YYYY-MM-DD').optional(),
    birthDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'birthDate must be YYYY-MM-DD').optional(),
    time: z
      .string()
      .trim()
      .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'time must be HH:MM (24-hour)')
      .nullable()
      .optional(),
    birthTime: z
      .string()
      .trim()
      .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'birthTime must be HH:MM (24-hour)')
      .nullable()
      .optional(),
    place: z.string().trim().min(2).max(200).optional(),
    placeName: z.string().trim().min(2).max(200).optional(),
    latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
    longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
    timezone: z.string().trim().max(80).nullable().optional(),
    timeZone: z.string().trim().max(80).nullable().optional(),
    gender: z.enum(['male', 'female', 'other', 'prefer_not_to_say']).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.personName && !data.name) {
      ctx.addIssue({ code: 'custom', path: ['personName'], message: 'personName is required' });
    }
    if (!data.dob && !data.birthDate) {
      ctx.addIssue({ code: 'custom', path: ['dob'], message: 'dob (YYYY-MM-DD) is required' });
    }
    if (!data.place && !data.placeName) {
      ctx.addIssue({ code: 'custom', path: ['place'], message: 'place is required' });
    }
  })
  .transform((data) => ({
    personName: (data.personName || data.name).trim(),
    dob: data.dob || data.birthDate,
    time: data.time !== undefined ? (data.time ? data.time.slice(0, 5) : null) : data.birthTime ? data.birthTime.slice(0, 5) : null,
    place: (data.place || data.placeName).trim(),
    gender: data.gender || null,
    latitude: data.latitude ?? null,
    longitude: data.longitude ?? null,
    timezone: data.timezone || data.timeZone || null,
  }));

const kundliIdParamSchema = z.object({
  kundliId: z.string().uuid('Invalid kundliId format'),
});

const sendMessageSchema = z.object({
  kundliId: z.string().uuid('Invalid kundliId format'),
  message: z
    .string()
    .trim()
    .min(1, 'Please enter a question')
    .max(1000, 'Keep each question under 1,000 characters'),
  language: z.enum(['en', 'hi', 'sa', 'bn', 'mr', 'te', 'ta', 'gu', 'ur', 'kn', 'or', 'ml', 'pa']).optional().default('en'),
  clientMessageId: z.string().uuid('Invalid clientMessageId format').optional(),
});

module.exports = {
  createKundliSchema,
  kundliIdParamSchema,
  sendMessageSchema,
};
