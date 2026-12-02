'use strict';

const { TOKEN_REFRESH_HINT_HEADER } = require('../config/constants');
const { env } = require('../config/env');
const { cacheKeys, redis } = require('../cache/redis');
const { logger } = require('../logging/logger');
const { setContextUser } = require('../logging/requestContext');
const { getAuthUser, getRoleAccess } = require('../modules/authz/authz.service');
const { AppError, ERROR_CODES } = require('../utils/AppError');
const { verifyAccessToken } = require('../utils/tokens');
const { revokedSessions } = require('../modules/auth/auth.memory');

const BEARER_PREFIX = 'Bearer ';

const logAuthenticationFailure = (req, stage, error, details = {}) => {
  logger.warn('auth.authentication_failed', {
    stage,
    code: error instanceof AppError ? error.code : ERROR_CODES.internal,
    message: error instanceof Error ? error.message : 'Unknown authentication error',
    method: req.method,
    path: req.originalUrl?.split('?')[0],
    ...details,
  });
};

const readBearerToken = (req) => {
  const header = req.headers.authorization;
  if (!header?.startsWith(BEARER_PREFIX)) {
    throw AppError.unauthorized('Authorization header with a Bearer token is required', ERROR_CODES.tokenMissing);
  }
  const token = header.slice(BEARER_PREFIX.length).trim();
  if (!token) {
    throw AppError.unauthorized('Authorization header with a Bearer token is required', ERROR_CODES.tokenMissing);
  }
  return token;
};

// Revocation is checked fail-closed: if Redis is unreachable we refuse rather than accept a possibly revoked session.
const assertSessionNotRevoked = async (sessionId) => {
  let revoked;
  try {
    revoked = await redis.exists(cacheKeys.revokedSession(sessionId));
  } catch (error) {
    logger.error('auth.revocation_check_failed', { error });
    throw AppError.unavailable();
  }
  if (revoked) {
    throw AppError.unauthorized('Session has been signed out', ERROR_CODES.sessionRevoked);
  }

  // Check in-memory revoked sessions as a fallback
  if (revokedSessions.has(sessionId)) {
    throw AppError.unauthorized('Session has been signed out', ERROR_CODES.sessionRevoked);
  }
};

/** Authentication gate for every protected route; identical for browsers and API clients such as Postman. */
const authenticate = async (req, res, next) => {
  let claims;
  try {
    claims = verifyAccessToken(readBearerToken(req));
  } catch (error) {
    logAuthenticationFailure(req, 'token_verification', error);
    throw error;
  }

  if (!env.DB_ENABLED) {
    if (revokedSessions.has(claims.sessionId)) {
      const error = AppError.unauthorized('Session has been signed out', ERROR_CODES.sessionRevoked);
      logAuthenticationFailure(req, 'session_revocation_check', error, { sessionId: claims.sessionId });
      throw error;
    }
  } else {
    try {
      await assertSessionNotRevoked(claims.sessionId);
    } catch (error) {
      logAuthenticationFailure(req, 'session_revocation_check', error, { sessionId: claims.sessionId });
      throw error;
    }
  }

  // Role and active flag always come from the database/cache, never from the token, so changes apply immediately.
  let user;
  try {
    user = await getAuthUser(claims.userId);
  } catch (error) {
    logAuthenticationFailure(req, 'user_lookup', error, { userId: claims.userId });
    throw AppError.unavailable('Authentication data is temporarily unavailable');
  }
  if (!user) {
    const error = AppError.unauthorized('Account no longer exists', ERROR_CODES.sessionRevoked);
    logAuthenticationFailure(req, 'user_lookup', error, { userId: claims.userId });
    throw error;
  }

  let access;
  try {
    access = await getRoleAccess(user.roleId);
  } catch (error) {
    logAuthenticationFailure(req, 'role_access_lookup', error, { roleId: user.roleId, userId: claims.userId });
    throw AppError.unavailable('Authentication data is temporarily unavailable');
  }

  if (!user.isActive || !access.isActive) {
    const error = AppError.forbidden('Account is disabled', ERROR_CODES.accountDisabled);
    logAuthenticationFailure(req, 'account_access_check', error, { roleId: user.roleId, userId: claims.userId });
    throw error;
  }
  req.auth = {
    user,
    sessionId: claims.sessionId,
    tokenId: claims.tokenId,
    permissions: access.permissions,
    access,
    accessTokenExpiresAt: claims.expiresAt,
  };
  setContextUser(user);

  const secondsLeft = (claims.expiresAt.getTime() - Date.now()) / 1000;
  if (secondsLeft < env.ACCESS_TOKEN_REFRESH_HINT_SECONDS) {
    res.setHeader(TOKEN_REFRESH_HINT_HEADER, 'true');
  }
  next();
};

module.exports = {
  authenticate,
};
