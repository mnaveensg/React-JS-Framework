'use strict';

const { logger } = require('../logging/logger');

/**
 * Wraps a controller action so every failure is logged with its action name, method and path before being handed
 * to the centralised error handler. This is the only place controller code needs to think about error handling,
 * and the pattern the `require-controller-error-handling` lint rule checks for.
 */
const controllerHandler = (action, handler) => async (req, res, next) => {
  try {
    await handler(req, res, next);
  } catch (error) {
    logger.error(`controller.${action}_failed`, {
      action,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      error,
    });
    next(error);
  }
};

module.exports = {
  controllerHandler,
};
