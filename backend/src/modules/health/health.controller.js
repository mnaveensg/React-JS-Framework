'use strict';

const { query } = require('../../db/database');
const { isRedisEnabled, redis } = require('../../cache/redis');
const { env } = require('../../config/env');
const { logger } = require('../../logging/logger');
const { controllerHandler } = require('../../controllers/controllerHandler');
const { HTTP_STATUS } = require('../../utils/httpStatus');
const { sendSuccess } = require('../../utils/response');

const getLiveness = controllerHandler('health.live', (_req, res) => {
  sendSuccess(res, { status: 'ok' });
});

const getReadiness = controllerHandler('health.ready', async (_req, res) => {
  const checks = await Promise.allSettled([
    env.DB_ENABLED ? query('SELECT 1 AS ok') : Promise.resolve(),
    isRedisEnabled() ? redis.ping() : Promise.resolve('PONG'),
  ]);
  const [database, cache] = checks;
  const ready = database.status === 'fulfilled' && cache.status === 'fulfilled';
  if (!ready) {
    logger.error('health.not_ready', {
      database: database.status === 'rejected' ? database.reason : 'ok',
      cache: cache.status === 'rejected' ? cache.reason : 'ok',
    });
  }
  res.status(ready ? HTTP_STATUS.OK : HTTP_STATUS.SERVICE_UNAVAILABLE).json({
    success: ready,
    data: {
      status: ready ? 'ready' : 'degraded',
      database: database.status === 'fulfilled',
      databaseMode: env.DB_ENABLED ? 'sqlserver' : 'disabled',
      cache: cache.status === 'fulfilled',
      cacheMode: isRedisEnabled() ? 'redis' : 'memory-development',
      productionSafe: env.DB_ENABLED && isRedisEnabled(),
    },
  });
});

module.exports = {
  getLiveness,
  getReadiness,
};
