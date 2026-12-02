'use strict';

const { HTTP_STATUS } = require('./httpStatus');

const ERROR_CODES = {
  badRequest: 'BAD_REQUEST',
  validation: 'VALIDATION_ERROR',
  unauthorized: 'UNAUTHORIZED',
  tokenMissing: 'TOKEN_MISSING',
  tokenInvalid: 'TOKEN_INVALID',
  tokenExpired: 'TOKEN_EXPIRED',
  sessionRevoked: 'SESSION_REVOKED',
  invalidCredentials: 'INVALID_CREDENTIALS',
  accountLocked: 'ACCOUNT_LOCKED',
  accountDisabled: 'ACCOUNT_DISABLED',
  refreshTokenInvalid: 'REFRESH_TOKEN_INVALID',
  refreshTokenExpired: 'REFRESH_TOKEN_EXPIRED',
  refreshTokenRotated: 'REFRESH_TOKEN_ROTATED',
  refreshTokenReused: 'REFRESH_TOKEN_REUSED',
  sessionExpired: 'SESSION_EXPIRED',
  mfaInvalid: 'MFA_INVALID',
  mfaChallengeInvalid: 'MFA_CHALLENGE_INVALID',
  accessDenied: 'ACCESS_DENIED',
  notFound: 'NOT_FOUND',
  conflict: 'CONFLICT',
  duplicate: 'DUPLICATE',
  inUse: 'IN_USE',
  protectedResource: 'PROTECTED_RESOURCE',
  roleNotMapped: 'ROLE_NOT_MAPPED_TO_DEPARTMENT',
  tooManyRequests: 'TOO_MANY_REQUESTS',
  unavailable: 'SERVICE_UNAVAILABLE',
  databaseDisabled: 'DATABASE_DISABLED',
  internal: 'INTERNAL_ERROR',
};

/** Expected, client-facing failure. Anything else that reaches the error handler is treated as a 500. */
class AppError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.name = 'AppError';
  }

  static badRequest(message, code = ERROR_CODES.badRequest, details) {
    return new AppError(HTTP_STATUS.BAD_REQUEST, code, message, details);
  }
  static unauthorized(message = 'Authentication required', code = ERROR_CODES.unauthorized) {
    return new AppError(HTTP_STATUS.UNAUTHORIZED, code, message);
  }
  static forbidden(message = 'You do not have access to this resource', code = ERROR_CODES.accessDenied) {
    return new AppError(HTTP_STATUS.FORBIDDEN, code, message);
  }
  static notFound(message = 'Resource not found') {
    return new AppError(HTTP_STATUS.NOT_FOUND, ERROR_CODES.notFound, message);
  }
  static conflict(message, code = ERROR_CODES.conflict) {
    return new AppError(HTTP_STATUS.CONFLICT, code, message);
  }
  static tooManyRequests(message = 'Too many requests, please try again later', code = ERROR_CODES.tooManyRequests) {
    return new AppError(HTTP_STATUS.TOO_MANY_REQUESTS, code, message);
  }
  static unavailable(message = 'Service temporarily unavailable') {
    return new AppError(HTTP_STATUS.SERVICE_UNAVAILABLE, ERROR_CODES.unavailable, message);
  }
}

module.exports = {
  ERROR_CODES,
  AppError,
};
