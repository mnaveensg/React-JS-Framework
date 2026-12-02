'use strict';

const { randomUUID } = require('node:crypto');

const { REQUEST_ID_HEADER } = require('../config/constants');
const { logger } = require('../logging/logger');
const { getContext, runWithContext } = require('../logging/requestContext');

const SAFE_REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

/** Mount first: gives every response (even rate-limit and malformed-JSON errors) a request id. */
const assignRequestId = (req, res, next) => {
  const incoming = req.header(REQUEST_ID_HEADER);
  const requestId = incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
};

/** Mount after body parsers: async context can be lost across body-stream callbacks. */
const requestContext = (req, res, next) => {
  runWithContext({ requestId: String(res.locals.requestId), ip: req.ip }, () => next());
};

const httpLogger = (req, res, next) => {
  const startedAt = process.hrtime.bigint();
  const context = getContext(); // captured now; the 'finish' event does not run inside the request's async context

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    // Path only: query strings can carry search terms with personal data.
    logger.log(level, 'http.request', {
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      durationMs: Math.round(durationMs),
      requestId: context?.requestId,
      userId: context?.userId,
      username: context?.username,
      ip: context?.ip,
    });
  });
  next();
};

module.exports = {
  assignRequestId,
  requestContext,
  httpLogger,
};
