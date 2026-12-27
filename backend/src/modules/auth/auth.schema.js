const { z } = require('zod');

const emailSchema = z.string().trim().email('Enter a valid email address').max(254);

const phoneSchema = z
  .string()
  .trim()
  .min(8, 'Enter a valid phone number')
  .max(20, 'Enter a valid phone number')
  .refine((val) => {
    const digits = val.replace(/\D/g, '');
    return digits.length >= 10 && digits.length <= 15;
  }, 'Enter a valid phone number');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

const dateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be in YYYY-MM-DD format');

const timeSchema = z
  .string()
  .trim()
  .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Birth time must be in HH:MM format')
  .nullable()
  .optional();

// Matches Nakshatra Aura's birth-chart payload shape (both flat and nested `place` object)
const birthProfileSchema = z
  .object({
    fullName: z.string().trim().min(1).max(120).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    dob: dateSchema.optional(),
    birthDate: dateSchema.optional(),
    birthTime: timeSchema,
    birth_time: timeSchema,
    placeId: z.string().trim().max(120).optional(),
    placeName: z.string().trim().min(1).max(200).optional(),
    admin1: z.string().trim().max(120).nullable().optional(),
    country: z.string().trim().max(120).nullable().optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    timezone: z.string().trim().min(1).max(80).optional(),
    timeZone: z.string().trim().min(1).max(80).optional(),
    rememberOnDevice: z.boolean().optional(),
    place: z
      .object({
        id: z.union([z.string(), z.number()]).optional(),
        name: z.string().trim().min(1).max(120).optional(),
        admin1: z.string().trim().max(120).nullable().optional(),
        country: z.string().trim().max(120).nullable().optional(),
        latitude: z.coerce.number().min(-90).max(90),
        longitude: z.coerce.number().min(-180).max(180),
        timeZone: z.string().trim().min(1).max(80).optional(),
        timezone: z.string().trim().min(1).max(80).optional(),
      })
      .optional(),
  })
  .superRefine((data, ctx) => {
    const hasDob = Boolean(data.dob || data.birthDate);
    const hasLat = data.latitude !== undefined || data.place?.latitude !== undefined;
    const hasLng = data.longitude !== undefined || data.place?.longitude !== undefined;
    const hasTz = Boolean(data.timezone || data.timeZone || data.place?.timeZone || data.place?.timezone);
    const hasPlaceName = Boolean(data.placeName || data.place?.name);

    if (!hasDob) {
      ctx.addIssue({ code: 'custom', path: ['dob'], message: 'dob or birthDate is required' });
    }
    if (!hasPlaceName) {
      ctx.addIssue({ code: 'custom', path: ['placeName'], message: 'placeName or place.name is required' });
    }
    if (!hasLat || !hasLng) {
      ctx.addIssue({ code: 'custom', path: ['latitude'], message: 'latitude and longitude are required' });
    }
    if (!hasTz) {
      ctx.addIssue({ code: 'custom', path: ['timezone'], message: 'timezone/timeZone is required' });
    }
  });

const registerSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(120),
    email: emailSchema.optional(),
    phone: phoneSchema.optional(),
    password: passwordSchema,
    referralCode: z.string().trim().max(32).optional(),
    rememberDevice: z.boolean().optional(),
    birthProfile: birthProfileSchema.optional(),
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: 'Provide at least an email address or a phone number',
    path: ['email'],
  });

const loginSchema = z
  .object({
    identifier: z.string().trim().min(3).max(254).optional(),
    email: emailSchema.optional(),
    phone: phoneSchema.optional(),
    password: z.string().min(1, 'Password is required').max(128),
  })
  .refine((data) => Boolean(data.identifier || data.email || data.phone), {
    message: 'Provide email, phone, or identifier',
    path: ['identifier'],
  });

const otpRequestSchema = z
  .object({
    destination: z.string().trim().min(3).max(254).optional(),
    phone: phoneSchema.optional(),
    email: emailSchema.optional(),
    purpose: z.enum(['login', 'verify_email', 'verify_phone']).default('login'),
  })
  .refine((data) => Boolean(data.destination || data.phone || data.email), {
    message: 'Provide phone, email, or destination',
    path: ['destination'],
  });

const otpVerifySchema = z
  .object({
    destination: z.string().trim().min(3).max(254).optional(),
    phone: phoneSchema.optional(),
    email: emailSchema.optional(),
    code: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
    purpose: z.enum(['login', 'verify_email', 'verify_phone']).default('login'),
    name: z.string().trim().min(1).max(120).optional(),
    referralCode: z.string().trim().max(32).optional(),
    rememberDevice: z.boolean().optional(),
    birthProfile: birthProfileSchema.optional(),
  })
  .refine((data) => Boolean(data.destination || data.phone || data.email), {
    message: 'Provide phone, email, or destination',
    path: ['destination'],
  });

const refreshSchema = z
  .object({
    refreshToken: z.string().trim().min(20).max(512).optional(),
  })
  .optional()
  .default({});

const logoutSchema = z
  .object({
    refreshToken: z.string().trim().min(20).max(512).optional(),
    allDevices: z.boolean().optional(),
  })
  .optional()
  .default({});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: passwordSchema,
});

module.exports = {
  emailSchema,
  phoneSchema,
  passwordSchema,
  birthProfileSchema,
  registerSchema,
  loginSchema,
  otpRequestSchema,
  otpVerifySchema,
  refreshSchema,
  logoutSchema,
  changePasswordSchema,
};
