const http = require('http');
const { env } = require('./config/env');
const { pool } = require('./db/pool');
const { app, logger } = require('./app');

const server = http.createServer(app);

server.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, env: env.NODE_ENV, corsOrigins: env.corsOrigins },
    'Nakshatra Aura API server (Phase 1) listening'
  );
});

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down server...');
  server.close(async () => {
    try {
      await pool.end();
      logger.info('Database pool closed.');
      process.exit(0);
    } catch (err) {
      logger.error({ err: err.message }, 'Error closing database pool');
      process.exit(1);
    }
  });

  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
