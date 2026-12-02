'use strict';

const { logger } = require('../logging/logger');
const { hasAccess } = require('../modules/authz/authz.service');
const { AppError } = require('../utils/AppError');

/** Authorisation gate: the caller's role must grant `level` on at least one of the screens. Place after `authenticate`. */
const requireAnyAccess = (screenKeys, level) => (req, _res, next) => {
  const auth = req.auth;
  if (!auth) {
    throw AppError.unauthorized();
  }
  if (!screenKeys.some((screenKey) => hasAccess(auth.permissions, screenKey, level))) {
    logger.warn('authz.denied', { screenKeys, level, method: req.method, path: req.originalUrl.split('?')[0] });
    throw AppError.forbidden(`Missing ${level} access to ${screenKeys.join(' / ')}`);
  }
  next();
};

const requireAccess = (screenKey, level) => requireAnyAccess([screenKey], level);

const getAuth = (req) => {
  if (!req.auth) {
    throw AppError.unauthorized();
  }
  return req.auth;
};

module.exports = {
  requireAnyAccess,
  requireAccess,
  getAuth,
};
