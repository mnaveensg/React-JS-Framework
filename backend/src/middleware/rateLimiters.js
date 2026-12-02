'use strict';

const { rateLimit } = require('express-rate-limit');
const { env } = require('../config/env');
const { logger } = require('../logging/logger');
const { AppError } = require('../utils/AppError');

const buildLimiter = (name, windowMs, limit) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // In-memory counters are per instance; use a shared store (rate-limit-redis) when running several instances.
    handler: (req, _res, next) => {
      logger.warn('rate_limit.exceeded', { limiter: name, ip: req.ip, path: req.originalUrl.split('?')[0] });
      next(AppError.tooManyRequests());
    },
  });

const globalLimiter = buildLimiter('global', 60_000, env.RATE_LIMIT_GLOBAL_PER_MINUTE);
const authLimiter = buildLimiter('auth', 15 * 60_000, env.RATE_LIMIT_AUTH_PER_15_MIN);

module.exports = {
  globalLimiter,
  authLimiter,
};
