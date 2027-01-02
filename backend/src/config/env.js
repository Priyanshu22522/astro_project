const path = require('path');
const dotenv = require('dotenv');
const { z } = require('zod');

// Load backend/.env first, then root .env (where `neon env pull` writes DATABASE_URL)
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const boolFromEnv = z
  .union([z.boolean(), z.string()])
  .transform((value) => {
    if (typeof value === 'boolean') return value;
    return ['true', '1', 'yes'].includes(value.trim().toLowerCase());
  });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  APP_TIMEZONE: z.string().min(1).default('Asia/Kolkata'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  CORS_ORIGINS: z
    .string()
    .default('https://astro-y6r4.netlify.app,https://nakshatra-aura.netlify.app,https://nakshatra-aura.vercel.app,http://localhost:3000,http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_URL_UNPOOLED: z.string().optional(),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  OTP_PEPPER: z.string().min(32, 'OTP_PEPPER must be at least 32 characters'),
  OTP_TTL_MINUTES: z.coerce.number().int().min(1).max(30).default(5),
  COOKIE_SECURE: boolFromEnv.optional(),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).optional(),
  COOKIE_DOMAIN: z.string().optional(),
  ENABLE_DEV_OTP_RESPONSE: boolFromEnv.default(false),
  REFRESH_COOKIE_NAME: z.string().default('na_refresh_token'),
  ALLOW_BODY_REFRESH_TOKEN: boolFromEnv.default(true),
  // OTP delivery (Email via Resend, SMS via MSG91 — all optional)
  EMAIL_PROVIDER: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default('Nakshatra Aura <onboarding@resend.dev>'),
  SMS_PROVIDER: z.string().optional(),
  MSG91_AUTH_KEY: z.string().optional(),
  MSG91_TEMPLATE_ID: z.string().optional(),
  MSG91_SENDER_ID: z.string().optional(),
  // Phase 2 & 3: Kundli & AI Chatbot (all optional with safe defaults)
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  ASTRO_PROVIDER: z.string().default('vedastro'),
  ASTRO_API_URL: z.string().optional(),
  ASTRO_API_KEY: z.string().optional(),
  FREE_KUNDLI_LIMIT: z.coerce.number().int().min(0).default(1),
  FREE_QUESTION_LIMIT: z.coerce.number().int().min(0).default(2),
  EXTRA_QUESTION_PRICE_PAISE: z.coerce.number().int().min(100).default(2000),
  EXTRA_KUNDLI_PRICE_PAISE: z.coerce.number().int().min(100).default(4900),
  TOKENS_PER_COIN: z.coerce.number().int().min(1).default(100),
  // Phase 4-9: Payments, Geocoding, Notifications & Storage (all optional)
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  GEOCODE_API_URL: z.string().default('https://geocoding-api.open-meteo.com/v1/search'),
  WHATSAPP_API_KEY: z.string().optional(),
  STORAGE_BUCKET: z.string().optional(),
  ORDER_EXPIRY_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }

  const data = parsed.data;
  const isProd = data.NODE_ENV === 'production';

  return {
    ...data,
    isProd,
    corsOrigins: data.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    cookieSecure: data.COOKIE_SECURE ?? isProd,
    cookieSameSite: data.COOKIE_SAMESITE ?? (isProd ? 'none' : 'lax'),
    cookieDomain: data.COOKIE_DOMAIN?.trim() || undefined,
    enableDevOtpResponse: !isProd && data.ENABLE_DEV_OTP_RESPONSE,
  };
}

const env = loadEnv();

module.exports = { env, loadEnv };
