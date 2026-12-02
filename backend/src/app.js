'use strict';

const cookieParser = require('cookie-parser');
const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const { API_PREFIX, REQUEST_ID_HEADER, TOKEN_REFRESH_HINT_HEADER } = require('./config/constants');
const { env } = require('./config/env');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { globalLimiter } = require('./middleware/rateLimiters');
const { assignRequestId, httpLogger, requestContext } = require('./middleware/requestLogging');
const { apiRouter } = require('./routes');

const BODY_LIMIT = '100kb';

const createApp = () => {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(assignRequestId);
  app.use(helmet());
  // Tokens, profiles and recovery codes must never be stored by browsers or shared proxies.
  app.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(
    cors({
      origin: env.CORS_ORIGINS,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', REQUEST_ID_HEADER],
      exposedHeaders: [TOKEN_REFRESH_HINT_HEADER, 'X-Request-Id'],
      maxAge: 600,
    }),
  );
  app.use(globalLimiter);
  app.use(express.json({ limit: BODY_LIMIT }));
  app.use(cookieParser());
  app.use(requestContext); // after body parsing so the async context survives the body stream
  app.use(httpLogger);

  app.use(API_PREFIX, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};

module.exports = {
  createApp,
};
