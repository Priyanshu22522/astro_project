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
const chatRoutes = require('./modules/chat/chat.routes');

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
      // Allow requests with no Origin header (curl, Postman, server-to-server health checks)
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
app.use(express.json({ limit: '100kb' }));

// Liveness & readiness probes
app.get('/health', (_req, res) => {
  sendSuccess(res, { status: 'ok', service: 'nakshatra-aura-api', phase: 1 });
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

// API routes (public routes stay mounted ABOVE the authenticated chat router)
const apiV1 = express.Router();
apiV1.use(apiLimiter);
apiV1.use('/auth', authRoutes);
apiV1.use('/me', usersRoutes);
apiV1.use('/admin', adminRoutes);
apiV1.use('/', chatRoutes);

app.use('/api/v1', apiV1);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = { app, logger };
