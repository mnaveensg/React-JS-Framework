'use strict';

const { createApp } = require('./app');
const { connectRedis, disconnectRedis } = require('./cache/redis');
const { env } = require('./config/env');
const { closePool, getPool } = require('./db/database');
const { startMaintenance } = require('./jobs/maintenance');
const { flushLoggers, logger } = require('./logging/logger');

const SHUTDOWN_TIMEOUT_MS = 15_000;
const REQUEST_TIMEOUT_MS = 30_000; // slow clients must not hold connections open indefinitely

const start = async () => {
  // Dependencies are connected before listening: a broken database or cache fails the deploy, not the first user.
  if (env.DB_ENABLED) await getPool();
  await connectRedis();
  logger.info('dependencies.connected', {
    database: env.DB_ENABLED ? env.DB_SERVER : 'disabled',
    redis: env.REDIS_ENABLED ? 'connected' : 'disabled-memory',
  });

  const server = createApp().listen(env.PORT, () => {
    logger.info('server.listening', { port: env.PORT, environment: env.NODE_ENV });
  });
  server.requestTimeout = REQUEST_TIMEOUT_MS;
  const stopMaintenance = env.DB_ENABLED ? startMaintenance() : () => undefined;

  let shuttingDown = false;
  const shutdown = async (signal, exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info('server.shutdown_started', { signal });
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();

    stopMaintenance();
    await new Promise((resolve) => server.close(() => resolve()));
    await Promise.allSettled([closePool(), disconnectRedis()]);
    logger.info('server.shutdown_complete');
    await flushLoggers();
    process.exit(exitCode);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    logger.error('process.unhandled_rejection', { error: reason });
    void shutdown('unhandledRejection', 1);
  });
  process.on('uncaughtException', (error) => {
    logger.error('process.uncaught_exception', { error });
    void shutdown('uncaughtException', 1);
  });
};

start().catch(async (error) => {
  logger.error('server.start_failed', { error });
  await flushLoggers();
  process.exit(1);
});
