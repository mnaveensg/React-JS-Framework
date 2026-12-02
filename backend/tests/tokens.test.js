import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { computeRefreshExpiry } = require('../src/modules/auth/auth.service');
const { signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken } = require('../src/utils/tokens');
const { AppError, ERROR_CODES } = require('../src/utils/AppError');
const { newId } = require('../src/utils/text');

const DAY_MS = 24 * 60 * 60 * 1000;

const codeOf = (action) => {
  try {
    action();
  } catch (error) {
    return error.code;
  }
  return undefined;
};

describe('access tokens', () => {
  it('round-trips claims', () => {
    const sessionId = newId();
    const { token, tokenId } = signAccessToken({ userId: 7, username: 'jane', sessionId });
    const claims = verifyAccessToken(token);
    expect(claims).toMatchObject({ userId: 7, username: 'jane', sessionId, tokenId });
    expect(claims.expiresAt.getTime() - Date.now()).toBeGreaterThan(23.9 * 60 * 60 * 1000);
  });

  it('rejects a refresh token presented as an access token (separate secrets)', () => {
    const refreshToken = signRefreshToken({ userId: 1, sessionId: newId(), tokenId: newId(), expiresAt: new Date(Date.now() + DAY_MS) });
    expect(() => verifyAccessToken(refreshToken)).toThrowError(AppError);
  });

  it('rejects tampered tokens with TOKEN_INVALID', () => {
    const { token } = signAccessToken({ userId: 1, username: 'jane', sessionId: newId() });
    expect(codeOf(() => verifyAccessToken(`${token}x`))).toBe(ERROR_CODES.tokenInvalid);
  });
});

describe('refresh tokens', () => {
  it('reports expiry as REFRESH_TOKEN_EXPIRED', () => {
    const token = signRefreshToken({ userId: 1, sessionId: newId(), tokenId: newId(), expiresAt: new Date(Date.now() - 1000) });
    expect(codeOf(() => verifyRefreshToken(token))).toBe(ERROR_CODES.refreshTokenExpired);
  });

  it('can be inspected after expiry when signing out', () => {
    const sessionId = newId();
    const token = signRefreshToken({ userId: 1, sessionId, tokenId: newId(), expiresAt: new Date(Date.now() - 1000) });
    expect(verifyRefreshToken(token, { ignoreExpiration: true }).sessionId).toBe(sessionId);
  });
});

describe('computeRefreshExpiry', () => {
  it('slides by the refresh TTL for a fresh session', () => {
    const now = new Date();
    expect(computeRefreshExpiry(now, now).getTime()).toBe(now.getTime() + 3 * DAY_MS);
  });

  it('never extends past the absolute session cap', () => {
    const now = new Date();
    const familyCreatedAt = new Date(now.getTime() - 6 * DAY_MS); // cap is 7 days, so only 1 day remains
    expect(computeRefreshExpiry(familyCreatedAt, now).getTime()).toBe(familyCreatedAt.getTime() + 7 * DAY_MS);
  });
});
