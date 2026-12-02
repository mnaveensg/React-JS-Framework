'use strict';

const { AUDIT_ACTIONS, ENTITY_TYPES, REFRESH_REVOKE_REASONS } = require('../../config/constants');
const { env } = require('../../config/env');
const { cacheKeys, redis } = require('../../cache/redis');
const { withTransaction } = require('../../db/database');
const { auditLogger, logger } = require('../../logging/logger');
const { setContextUser } = require('../../logging/requestContext');
const { AppError, ERROR_CODES } = require('../../utils/AppError');
const { verifyAgainstDummy, verifyPassword } = require('../../utils/password');
const { newId, sha256Hex } = require('../../utils/text');
const {
  signAccessToken,
  signMfaChallengeToken,
  signRefreshToken,
  verifyAccessToken,
  verifyMfaChallengeToken,
  verifyRefreshToken,
} = require('../../utils/tokens');
const { recordAudit } = require('../audit/audit.repository');
const { getAuthUser, getRoleAccess } = require('../authz/authz.service');
const {
  findRefreshToken,
  findUserForLogin,
  insertRefreshToken,
  revokeTokenFamily,
  rotateRefreshToken,
  touchLastLogin,
} = require('./auth.repository');
const {
  demoUser,
  getDemoUserForLogin,
  verifyDemoPassword,
  getDemoProfile,
  revokedSessions,
  insertMemoryRefreshToken,
  findMemoryRefreshToken,
  rotateMemoryRefreshToken,
  revokeMemoryFamily,
} = require('./auth.memory');

const { commitSecondFactor, isMfaEnrolled, isMfaRequired, planSecondFactor } = require('./mfa.service');

const DAY_MS = 24 * 60 * 60 * 1000;

const isMfaChallenge = (result) => 'mfaRequired' in result;

/** A refresh token lives REFRESH_TOKEN_TTL_DAYS, but never beyond SESSION_MAX_DAYS after the original login. */
const computeRefreshExpiry = (familyCreatedAt, now = new Date()) => {
  const slidingExpiry = now.getTime() + env.REFRESH_TOKEN_TTL_DAYS * DAY_MS;
  const absoluteExpiry = familyCreatedAt.getTime() + env.SESSION_MAX_DAYS * DAY_MS;
  return new Date(Math.min(slidingExpiry, absoluteExpiry));
};

const getSessionProfile = async (userId) => {
  const user = await getAuthUser(userId);
  if (!user) throw AppError.unauthorized('Account no longer exists', ERROR_CODES.sessionRevoked);
  const access = await getRoleAccess(user.roleId);
  return {
    user: {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      email: user.email,
      roleId: user.roleId,
      roleName: user.roleName,
      departmentId: user.departmentId,
      departmentName: user.departmentName,
    },
    permissions: access.permissions,
    menu: access.screens.map(({ screenKey, nameKey, route, menuGroup, sortOrder }) => ({
      screenKey,
      nameKey,
      route,
      menuGroup,
      sortOrder,
    })),
  };
};

// ---- login lockout (Redis). Fails open: an outage must not stop valid users, the IP rate limiter still applies. ----

const assertNotLocked = async (username, ip) => {
  try {
    const secondsLeft = await redis.ttl(cacheKeys.loginLock(username, ip));
    if (secondsLeft > 0) {
      throw AppError.tooManyRequests(
        `Too many failed attempts. Try again in ${Math.ceil(secondsLeft / 60)} minute(s).`,
        ERROR_CODES.accountLocked,
      );
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    logger.error('auth.lockout_check_failed', { error });
  }
};

const registerFailedLogin = async (username, ip) => {
  try {
    const failuresKey = cacheKeys.loginFailures(username, ip);
    const failures = await redis.incr(failuresKey);
    if (failures === 1) {
      await redis.expire(failuresKey, env.LOGIN_LOCKOUT_SECONDS);
    }
    if (failures >= env.LOGIN_MAX_ATTEMPTS) {
      await redis.set(cacheKeys.loginLock(username, ip), '1', 'EX', env.LOGIN_LOCKOUT_SECONDS);
      await redis.del(failuresKey);
      logger.warn('auth.account_locked', { attemptedUsername: username, ip, lockoutSeconds: env.LOGIN_LOCKOUT_SECONDS });
    }
  } catch (error) {
    logger.error('auth.failure_counter_failed', { error });
  }
};

const clearFailedLogins = async (username, ip) => {
  try {
    await redis.del(cacheKeys.loginFailures(username, ip));
  } catch (error) {
    logger.warn('auth.failure_counter_clear_failed', { error });
  }
};

/** Kills every access token of a session immediately (access tokens are otherwise valid until they expire). */
const markSessionRevoked = async (sessionId) => {
  await redis.set(cacheKeys.revokedSession(sessionId), '1', 'EX', env.ACCESS_TOKEN_TTL_SECONDS);
};

// ---- use cases ----

const issueRefreshToken = async (input, tx) => {
  const tokenId = newId();
  const expiresAt = computeRefreshExpiry(input.familyCreatedAt);
  const token = signRefreshToken({ userId: input.userId, sessionId: input.familyId, tokenId, expiresAt });
  await insertRefreshToken(
    {
      tokenId,
      familyId: input.familyId,
      userId: input.userId,
      tokenHash: sha256Hex(token),
      expiresAt,
      familyCreatedAt: input.familyCreatedAt,
      ipAddress: input.client.ip,
      userAgent: input.client.userAgent,
    },
    tx,
  );
  return { token, tokenId, expiresAt };
};

/** Opens a session (refresh token family) inside the caller's transaction. */
const openSession = async (user, client, tx) => {
  const familyId = newId();
  const issued = await issueRefreshToken({ userId: user.id, familyId, familyCreatedAt: new Date(), client }, tx);
  await touchLastLogin(user.id, tx);
  await recordAudit(
    { entityType: ENTITY_TYPES.session, entityId: familyId, action: AUDIT_ACTIONS.login, newValues: { ip: client.ip } },
    tx,
  );
  return { familyId, issued };
};

const toSessionTokens = async (user, opened) => {
  const access = signAccessToken({ userId: user.id, username: user.username, sessionId: opened.familyId });
  logger.info('auth.login_succeeded', { sessionId: opened.familyId });
  return {
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
    refreshToken: opened.issued.token,
    refreshTokenExpiresAt: opened.issued.expiresAt,
    profile: await getSessionProfile(user.id),
  };
};

const login = async (input, client) => {
  if (!env.DB_ENABLED) return loginWithoutDatabase(input, client);

  const ip = client.ip ?? 'unknown';
  await assertNotLocked(input.username, ip);

  const user = await findUserForLogin(input.username);
  const passwordMatches = user ? await verifyPassword(input.password, user.passwordHash) : await verifyAgainstDummy(input.password);

  if (!user || !passwordMatches) {
    await registerFailedLogin(input.username, ip);
    // Failed logins go to the audit file only: writing them to the database would let an attacker fill the table.
    auditLogger.warn('SESSION.LOGIN_FAILED', { attemptedUsername: input.username, ip });
    throw AppError.unauthorized('Invalid username or password', ERROR_CODES.invalidCredentials);
  }

  setContextUser(user); // from here on logs and audit rows are attributed to this user
  if (!user.isActive || !user.roleIsActive) {
    auditLogger.warn('SESSION.LOGIN_BLOCKED', { reason: 'account disabled' });
    throw AppError.forbidden('Account is disabled', ERROR_CODES.accountDisabled);
  }
  await clearFailedLogins(input.username, ip);

  if (await isMfaRequired(user)) {
    const challenge = signMfaChallengeToken({ userId: user.id, username: user.username });
    return {
      mfaRequired: true,
      mfaToken: challenge.token,
      mfaTokenExpiresAt: challenge.expiresAt,
      nonce: challenge.nonce,
      enrolled: await isMfaEnrolled(user.id),
    };
  }

  return toSessionTokens(user, await withTransaction((tx) => openSession(user, client, tx)));
};

/** Second step of sign-in. Wrong codes are counted separately from wrong passwords so a stolen password cannot reset the counter. */
const completeMfaLogin = async (input, client) => {
  const claims = verifyMfaChallengeToken(input.mfaToken);
  const attemptKey = `${claims.username}#mfa`;
  const ip = client.ip ?? 'unknown';
  await assertNotLocked(attemptKey, ip);

  const user = await findUserForLogin(claims.username);
  if (!user || user.id !== claims.userId || !user.isActive || !user.roleIsActive) {
    throw AppError.unauthorized('The sign-in challenge is no longer valid', ERROR_CODES.mfaChallengeInvalid);
  }
  setContextUser(user);

  let result;
  try {
    const plan = await planSecondFactor(user, input, claims.nonce);
    result = await withTransaction(async (tx) => {
      const recoveryCodes = await commitSecondFactor(user.id, plan, tx);
      return { recoveryCodes, opened: await openSession(user, client, tx) };
    });
  } catch (error) {
    if (error instanceof AppError && error.code === ERROR_CODES.mfaInvalid) {
      await registerFailedLogin(attemptKey, ip);
      auditLogger.warn('SESSION.MFA_FAILED', { ip });
    }
    throw error;
  }

  await clearFailedLogins(attemptKey, ip);
  if (result.recoveryCodes) auditLogger.info('USER.MFA_ENROLLED', { userId: user.id });
  return { ...(await toSessionTokens(user, result.opened)), recoveryCodes: result.recoveryCodes };
};

const loginWithoutDatabase = async (input, client) => {
  const ip = client.ip ?? 'unknown';
  await assertNotLocked(input.username, ip);
  const user = getDemoUserForLogin(input.username);
  const passwordMatches = user ? verifyDemoPassword(input.password) : false;

  if (!user || !passwordMatches) {
    await registerFailedLogin(input.username, ip);
    throw AppError.unauthorized('Invalid username or password', ERROR_CODES.invalidCredentials);
  }

  await clearFailedLogins(input.username, ip);
  const familyId = newId();
  const now = new Date();
  const tokenId = newId();
  const expiresAt = computeRefreshExpiry(now);
  const refreshToken = signRefreshToken({ userId: user.id, sessionId: familyId, tokenId, expiresAt });
  insertMemoryRefreshToken({ tokenId, familyId, userId: user.id, tokenHash: sha256Hex(refreshToken), expiresAt, familyCreatedAt: now });

  const access = signAccessToken({ userId: user.id, username: user.username, sessionId: familyId });
  logger.info('auth.login_succeeded', { sessionId: familyId, databaseDisabled: true });
  return {
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
    refreshToken,
    refreshTokenExpiresAt: expiresAt,
    profile: getDemoProfile(),
  };
};

const rejectRevokedRefreshToken = async (stored) => {
  const revokedAt = stored.revokedAt?.getTime() ?? 0;
  const isRotated = stored.revokedReason === REFRESH_REVOKE_REASONS.rotated;

  if (isRotated && Date.now() - revokedAt <= env.REFRESH_REUSE_GRACE_SECONDS * 1000) {
    // Two tabs refreshed at once: the other request already holds the successor. Not an attack, the client retries.
    throw AppError.unauthorized('Refresh token was just rotated, retry with the latest cookie', ERROR_CODES.refreshTokenRotated);
  }

  if (isRotated) {
    // An old token came back after rotation: treat the whole session as stolen.
    const sessionId = stored.familyId.toLowerCase();
    await revokeTokenFamily(stored.familyId, REFRESH_REVOKE_REASONS.reuseDetected);
    try {
      await markSessionRevoked(sessionId);
    } catch (error) {
      logger.error('auth.session_revoke_cache_failed', { sessionId, error });
    }
    logger.warn('auth.refresh_reuse_detected', { sessionId, userId: stored.userId });
    auditLogger.warn('SESSION.REUSE_DETECTED', { sessionId, userId: stored.userId });
    throw AppError.unauthorized('Session revoked after suspicious activity, please sign in again', ERROR_CODES.refreshTokenReused);
  }

  throw AppError.unauthorized('Session has been signed out', ERROR_CODES.sessionRevoked);
};

const refresh = async (refreshToken, client) => {
  if (!env.DB_ENABLED) return refreshWithoutDatabase(refreshToken);

  const claims = verifyRefreshToken(refreshToken);
  const stored = await findRefreshToken(claims.tokenId);
  if (!stored || stored.userId !== claims.userId || stored.tokenHash !== sha256Hex(refreshToken)) {
    throw AppError.unauthorized('Invalid refresh token', ERROR_CODES.refreshTokenInvalid);
  }
  if (stored.revokedAt) {
    return rejectRevokedRefreshToken(stored);
  }

  const sessionId = stored.familyId.toLowerCase();
  if (Date.now() >= stored.familyCreatedAt.getTime() + env.SESSION_MAX_DAYS * DAY_MS) {
    await revokeTokenFamily(stored.familyId, REFRESH_REVOKE_REASONS.sessionExpired);
    throw AppError.unauthorized('Session expired, please sign in again', ERROR_CODES.sessionExpired);
  }

  const user = await getAuthUser(stored.userId);
  const access = user ? await getRoleAccess(user.roleId) : null;
  if (!user || !user.isActive || !access?.isActive) {
    await revokeTokenFamily(stored.familyId, REFRESH_REVOKE_REASONS.userDisabled);
    throw AppError.forbidden('Account is disabled', ERROR_CODES.accountDisabled);
  }
  setContextUser(user);

  const successor = await withTransaction(async (tx) => {
    const next = await issueRefreshToken({ userId: user.id, familyId: sessionId, familyCreatedAt: stored.familyCreatedAt, client }, tx);
    const won = await rotateRefreshToken(stored.tokenId, next.tokenId, REFRESH_REVOKE_REASONS.rotated, tx);
    if (won === 0) {
      throw AppError.unauthorized('Refresh token was just rotated, retry with the latest cookie', ERROR_CODES.refreshTokenRotated);
    }
    return next;
  });

  const accessToken = signAccessToken({ userId: user.id, username: user.username, sessionId });
  logger.info('auth.token_refreshed', { sessionId });
  return {
    accessToken: accessToken.token,
    accessTokenExpiresAt: accessToken.expiresAt,
    refreshToken: successor.token,
    refreshTokenExpiresAt: successor.expiresAt,
    profile: await getSessionProfile(user.id),
  };
};

const refreshWithoutDatabase = async (refreshToken) => {
  const claims = verifyRefreshToken(refreshToken);
  const stored = findMemoryRefreshToken(claims.tokenId);

  if (!stored || stored.userId !== claims.userId || stored.tokenHash !== sha256Hex(refreshToken)) {
    throw AppError.unauthorized('Invalid refresh token', ERROR_CODES.refreshTokenInvalid);
  }
  if (stored.revokedAt) {
    throw AppError.unauthorized('Session has been signed out', ERROR_CODES.sessionRevoked);
  }
  if (Date.now() >= stored.familyCreatedAt.getTime() + env.SESSION_MAX_DAYS * DAY_MS) {
    revokeMemoryFamily(stored.familyId, REFRESH_REVOKE_REASONS.sessionExpired);
    throw AppError.unauthorized('Session expired, please sign in again', ERROR_CODES.sessionExpired);
  }

  const successorTokenId = newId();
  const successorExpiresAt = computeRefreshExpiry(stored.familyCreatedAt);
  const successorToken = signRefreshToken({
    userId: stored.userId,
    sessionId: stored.familyId,
    tokenId: successorTokenId,
    expiresAt: successorExpiresAt,
  });

  const won = rotateMemoryRefreshToken(stored.tokenId, successorTokenId, REFRESH_REVOKE_REASONS.rotated);
  if (!won) {
    throw AppError.unauthorized('Refresh token was just rotated, retry with the latest cookie', ERROR_CODES.refreshTokenRotated);
  }

  insertMemoryRefreshToken({
    tokenId: successorTokenId,
    familyId: stored.familyId,
    userId: stored.userId,
    tokenHash: sha256Hex(successorToken),
    expiresAt: successorExpiresAt,
    familyCreatedAt: stored.familyCreatedAt,
  });

  const access = signAccessToken({ userId: demoUser.id, username: demoUser.username, sessionId: stored.familyId });
  return {
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
    refreshToken: successorToken,
    refreshTokenExpiresAt: successorExpiresAt,
    profile: getDemoProfile(),
  };
};

const identifySession = (input) => {
  try {
    if (input.refreshToken) {
      const claims = verifyRefreshToken(input.refreshToken, { ignoreExpiration: true });
      return { sessionId: claims.sessionId, userId: claims.userId };
    }
    if (input.accessToken) {
      const claims = verifyAccessToken(input.accessToken, { ignoreExpiration: true });
      return { sessionId: claims.sessionId, userId: claims.userId };
    }
  } catch {
    // Signing out with a garbage token is a no-op, not an error.
  }
  return null;
};

/** Idempotent: unknown, expired or already revoked sessions simply succeed. */
const logout = async (input) => {
  const session = identifySession(input);
  if (!session) return;

  if (!env.DB_ENABLED) {
    revokeMemoryFamily(session.sessionId, REFRESH_REVOKE_REASONS.logout);
    revokedSessions.add(session.sessionId);
    logger.info('auth.logout', { sessionId: session.sessionId, databaseDisabled: true });
    return;
  }

  const user = await getAuthUser(session.userId);
  if (user) setContextUser(user);

  await revokeTokenFamily(session.sessionId, REFRESH_REVOKE_REASONS.logout);
  await markSessionRevoked(session.sessionId);
  await recordAudit({ entityType: ENTITY_TYPES.session, entityId: session.sessionId, action: AUDIT_ACTIONS.logout });
  logger.info('auth.logout', { sessionId: session.sessionId });
};

module.exports = {
  isMfaChallenge,
  computeRefreshExpiry,
  getSessionProfile,
  login,
  completeMfaLogin,
  refresh,
  logout,
};
