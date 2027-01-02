const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const pino = require('pino');
const pinoHttp = require('pino-http');

const { env } = require('./config/env');
const { checkDatabaseReady } = require('./db/pool');
const { apiLimiter } = require('./middleware/rateLimit');
const { notFoundHandler, errorHandler } = require('./middleware/error');
const { sendSuccess } = require('./utils/response');

const authRoutes = require('./modules/auth/auth.routes');
const usersRoutes = require('./modules/users/users.routes');
const adminRoutes = require('./modules/admin/admin.routes');
const catalogRoutes = require('./modules/catalog/catalog.routes');
const cartRoutes = require('./modules/cart/cart.routes');
const plansRoutes = require('./modules/plans/plans.routes');
const ordersRoutes = require('./modules/orders/orders.routes');
const { paymentsRouter, razorpayWebhookHandler } = require('./modules/payments/payments.routes');
const referralsRoutes = require('./modules/referrals/referrals.routes');
const { router: tokensRoutes } = require('./modules/wallet/tokens.routes');
const creditsRoutes = require('./modules/credits/credits.routes');
const panditRoutes = require('./modules/pandit/pandit.routes');
const { router: kundliRoutes } = require('./modules/kundli/kundli.routes');
const chatRoutes = require('./modules/chat/chat.routes');
const { router: notificationsRoutes } = require('./modules/notifications/notifications.routes');

const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.isProd ? 'info' : 'debug',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      'req.body.password',
      'req.body.currentPassword',
      'req.body.newPassword',
      'req.body.code',
      'req.body.refreshToken',
      'req.body.birthProfile',
      'req.body.message',
      'req.body.content',
      'req.body.dob',
      'req.body.birthDate',
      'req.body.time',
      'req.body.birthTime',
    ],
    censor: '[REDACTED]',
  },
});

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', env.TRUST_PROXY);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (env.corsOrigins.includes(origin)) return callback(null, true);
      const err = new Error(`CORS origin "${origin}" is not allowed`);
      err.status = 403;
      err.code = 'CORS_FORBIDDEN';
      return callback(err);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  })
);

app.use(
  pinoHttp({
    logger,
    autoLogging: env.NODE_ENV !== 'test',
  })
);
app.use(cookieParser());

// IMPORTANT: Razorpay webhook MUST be mounted BEFORE express.json() so rawBody signature check works!
app.post(
  '/api/v1/webhooks/razorpay',
  express.raw({ type: 'application/json', limit: '1mb' }),
  razorpayWebhookHandler
);

app.use(express.json({ limit: '100kb' }));

// Liveness & readiness probes
app.get('/health', (_req, res) => {
  sendSuccess(res, { status: 'ok', service: 'nakshatra-aura-api', phase: 'complete' });
});

app.get('/ready', async (_req, res) => {
  try {
    await checkDatabaseReady();
    return sendSuccess(res, { status: 'ready', database: 'connected' });
  } catch (_err) {
    return res.status(503).json({
      success: false,
      error: { code: 'DATABASE_UNAVAILABLE', message: 'Database connection check failed.' },
    });
  }
});

// Mount API v1 routes: public routes ABOVE any router with router.use(requireAuth)
const apiV1 = express.Router();
apiV1.use(apiLimiter);

// Public + mixed routes
apiV1.use('/auth', authRoutes);
apiV1.use('/', catalogRoutes); // public GET /categories, /products, /products/:slug; auth POST review
apiV1.use('/', plansRoutes);   // public GET /plans; auth GET /subscriptions, /bookings

// Authenticated module routes
apiV1.use('/me', usersRoutes);
apiV1.use('/admin', adminRoutes);
apiV1.use('/', cartRoutes);
apiV1.use('/', ordersRoutes);
apiV1.use('/', paymentsRouter);
apiV1.use('/', referralsRoutes);
apiV1.use('/', tokensRoutes);
apiV1.use('/', creditsRoutes);
apiV1.use('/', panditRoutes);
apiV1.use('/', kundliRoutes);
apiV1.use('/', chatRoutes);
apiV1.use('/', notificationsRoutes);

app.use('/api/v1', apiV1);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = { app, logger };
