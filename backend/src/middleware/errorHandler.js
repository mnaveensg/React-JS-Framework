'use strict';

const { ZodError } = require('zod');
const { logger } = require('../logging/logger');
const { getContext } = require('../logging/requestContext');
const { AppError, ERROR_CODES } = require('../utils/AppError');
const { HTTP_STATUS } = require('../utils/httpStatus');

const send = (res, status, error) => {
  const requestId = getContext()?.requestId ?? res.locals.requestId;
  res.status(status).json({ success: false, error: { ...error, requestId } });
};

const httpStatusOf = (error) => {
  const status = error?.status;
  return typeof status === 'number' && status >= HTTP_STATUS.BAD_REQUEST && status < 500 ? status : undefined;
};

const notFoundHandler = (req, _res, next) => {
  next(AppError.notFound(`Route ${req.method} ${req.path} not found`));
};

// Express identifies error middleware by its 4-argument signature.
const errorHandler = (error, req, res, _next) => {
  if (res.headersSent) {
    logger.error('http.error_after_headers_sent', { error });
    res.end();
    return;
  }

  if (error instanceof ZodError) {
    send(res, HTTP_STATUS.BAD_REQUEST, {
      code: ERROR_CODES.validation,
      message: 'Request validation failed',
      details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    });
    return;
  }

  if (error instanceof AppError) {
    if (error.statusCode >= 500) {
      logger.error('http.app_error', { code: error.code, error });
    }
    send(res, error.statusCode, { code: error.code, message: error.message, details: error.details });
    return;
  }

  // Body-parser and similar libraries attach a 4xx `status` (invalid JSON, payload too large).
  const clientStatus = httpStatusOf(error);
  if (clientStatus) {
    send(res, clientStatus, {
      code: clientStatus === HTTP_STATUS.PAYLOAD_TOO_LARGE ? 'PAYLOAD_TOO_LARGE' : ERROR_CODES.badRequest,
      message: clientStatus === HTTP_STATUS.PAYLOAD_TOO_LARGE ? 'Request body is too large' : 'Malformed request',
    });
    return;
  }

  logger.error('http.unhandled_error', { method: req.method, path: req.originalUrl.split('?')[0], error });
  send(res, HTTP_STATUS.INTERNAL_SERVER_ERROR, {
    code: ERROR_CODES.internal,
    message: 'Something went wrong. Quote the request id when reporting this.',
  });
};

module.exports = {
  notFoundHandler,
  errorHandler,
};
