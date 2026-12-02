'use strict';

const jwt = require('jsonwebtoken');
const { MFA_CHALLENGE_TTL_SECONDS } = require('../config/constants');
const { env } = require('../config/env');
const { AppError, ERROR_CODES } = require('./AppError');
const { newId } = require('./text');

const ALGORITHM = 'HS256';
// A separate audience means a challenge token can never be used as an access token, and vice versa.
const MFA_AUDIENCE = `${env.JWT_AUDIENCE}:mfa`;

const verifyOptions = { algorithms: [ALGORITHM], issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE };

const toPayload = (decoded) => {
  if (typeof decoded === 'string') {
    throw AppError.unauthorized('Invalid token', ERROR_CODES.tokenInvalid);
  }
  return decoded;
};

const signAccessToken = (input) => {
  const tokenId = newId();
  const token = jwt.sign({ username: input.username, sid: input.sessionId }, env.JWT_ACCESS_SECRET, {
    algorithm: ALGORITHM,
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    subject: String(input.userId),
    jwtid: tokenId,
  });
  return { token, tokenId, expiresAt: new Date(Date.now() + env.ACCESS_TOKEN_TTL_SECONDS * 1000) };
};

const verifyAccessToken = (token, options = {}) => {
  try {
    const payload = toPayload(
      jwt.verify(token, env.JWT_ACCESS_SECRET, { ...verifyOptions, ignoreExpiration: options.ignoreExpiration ?? false }),
    );
    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || !payload.jti || typeof payload.sid !== 'string' || typeof payload.username !== 'string') {
      throw AppError.unauthorized('Invalid token', ERROR_CODES.tokenInvalid);
    }
    return {
      userId,
      username: payload.username,
      sessionId: payload.sid,
      tokenId: payload.jti,
      expiresAt: new Date((payload.exp ?? 0) * 1000),
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof jwt.TokenExpiredError) {
      throw AppError.unauthorized('Access token expired', ERROR_CODES.tokenExpired);
    }
    throw AppError.unauthorized('Invalid token', ERROR_CODES.tokenInvalid);
  }
};

const signRefreshToken = (input) =>
  jwt.sign({ sid: input.sessionId, exp: Math.floor(input.expiresAt.getTime() / 1000) }, env.JWT_REFRESH_SECRET, {
    algorithm: ALGORITHM,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    subject: String(input.userId),
    jwtid: input.tokenId,
  });

const verifyRefreshToken = (token, options = {}) => {
  try {
    const payload = toPayload(
      jwt.verify(token, env.JWT_REFRESH_SECRET, { ...verifyOptions, ignoreExpiration: options.ignoreExpiration ?? false }),
    );
    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || !payload.jti || typeof payload.sid !== 'string') {
      throw AppError.unauthorized('Invalid refresh token', ERROR_CODES.refreshTokenInvalid);
    }
    return { userId, sessionId: payload.sid, tokenId: payload.jti, expiresAt: new Date((payload.exp ?? 0) * 1000) };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof jwt.TokenExpiredError) {
      throw AppError.unauthorized('Refresh token expired', ERROR_CODES.refreshTokenExpired);
    }
    throw AppError.unauthorized('Invalid refresh token', ERROR_CODES.refreshTokenInvalid);
  }
};

/** Short-lived proof that the password step succeeded; it grants nothing except the right to attempt the second factor. */
const signMfaChallengeToken = (input) => {
  const nonce = newId();
  const token = jwt.sign({ username: input.username, nonce }, env.JWT_ACCESS_SECRET, {
    algorithm: ALGORITHM,
    expiresIn: MFA_CHALLENGE_TTL_SECONDS,
    issuer: env.JWT_ISSUER,
    audience: MFA_AUDIENCE,
    subject: String(input.userId),
  });
  return { token, nonce, expiresAt: new Date(Date.now() + MFA_CHALLENGE_TTL_SECONDS * 1000) };
};

const verifyMfaChallengeToken = (token) => {
  try {
    const payload = toPayload(
      jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: [ALGORITHM], issuer: env.JWT_ISSUER, audience: MFA_AUDIENCE }),
    );
    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || typeof payload.username !== 'string' || typeof payload.nonce !== 'string') {
      throw AppError.unauthorized('Invalid sign-in challenge', ERROR_CODES.mfaChallengeInvalid);
    }
    return { userId, username: payload.username, nonce: payload.nonce, expiresAt: new Date((payload.exp ?? 0) * 1000) };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw AppError.unauthorized('The sign-in challenge expired or is invalid, please sign in again', ERROR_CODES.mfaChallengeInvalid);
  }
};

module.exports = {
  signAccessToken,
  verifyAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  signMfaChallengeToken,
  verifyMfaChallengeToken,
};
