'use strict';

const { REFRESH_COOKIE_NAME, REFRESH_COOKIE_PATH } = require('../../config/constants');
const { env } = require('../../config/env');
const { controllerHandler } = require('../../controllers/controllerHandler');
const { getAuth } = require('../../middleware/requireAccess');
const { AppError, ERROR_CODES } = require('../../utils/AppError');
const { HTTP_STATUS } = require('../../utils/httpStatus');
const { sendNoContent, sendSuccess } = require('../../utils/response');
const { loginBodySchema, mfaVerifyBodySchema, refreshBodySchema } = require('./auth.schemas');
const { completeMfaLogin, getSessionProfile, isMfaChallenge, login, logout, refresh } = require('./auth.service');

const BEARER_PREFIX = 'Bearer ';

const cookieOptions = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: env.COOKIE_SAME_SITE,
  path: REFRESH_COOKIE_PATH,
  domain: env.COOKIE_DOMAIN,
});

const clientInfo = (req) => ({ ip: req.ip ?? null, userAgent: req.get('user-agent') ?? null });

const readCookie = (req) => {
  const value = req.cookies?.[REFRESH_COOKIE_NAME];
  return typeof value === 'string' ? value : undefined;
};

const sendSession = (res, session, status = HTTP_STATUS.OK) => {
  res.cookie(REFRESH_COOKIE_NAME, session.refreshToken, { ...cookieOptions(), expires: session.refreshTokenExpiresAt });
  sendSuccess(
    res,
    {
      tokenType: 'Bearer',
      accessToken: session.accessToken,
      accessTokenExpiresAt: session.accessTokenExpiresAt,
      refreshTokenExpiresAt: session.refreshTokenExpiresAt,
      // The refresh token only travels in the body for API clients that cannot use cookies (config-controlled).
      ...(env.RETURN_REFRESH_TOKEN_IN_BODY ? { refreshToken: session.refreshToken } : {}),
      profile: session.profile,
      // Shown exactly once, when the user enrols in MFA.
      ...(session.recoveryCodes ? { recoveryCodes: session.recoveryCodes } : {}),
    },
    { status },
  );
};

const postLogin = controllerHandler('auth.login', async (req, res) => {
  const result = await login(loginBodySchema.parse(req.body), clientInfo(req));
  if (isMfaChallenge(result)) {
    // No session and no cookie yet: the client must finish with POST /auth/mfa/verify.
    sendSuccess(res, {
      mfaRequired: true,
      mfaToken: result.mfaToken,
      mfaTokenExpiresAt: result.mfaTokenExpiresAt,
      nonce: result.nonce,
      enrolled: result.enrolled,
      googleClientId: env.GOOGLE_CLIENT_ID,
    });
    return;
  }
  sendSession(res, result);
});

const postMfaVerify = controllerHandler('auth.mfa_verify', async (req, res) => {
  sendSession(res, await completeMfaLogin(mfaVerifyBodySchema.parse(req.body), clientInfo(req)));
});

const postRefresh = controllerHandler('auth.refresh', async (req, res) => {
  const body = refreshBodySchema.parse(req.body ?? {});
  const token = readCookie(req) ?? body.refreshToken;
  if (!token) {
    throw AppError.unauthorized('Refresh token is missing', ERROR_CODES.refreshTokenInvalid);
  }
  try {
    sendSession(res, await refresh(token, clientInfo(req)));
  } catch (error) {
    // A dead session must not leave a useless cookie behind. A rotation race keeps it: the winner just set a newer one.
    const isRace = error instanceof AppError && error.code === ERROR_CODES.refreshTokenRotated;
    if (!isRace) {
      res.clearCookie(REFRESH_COOKIE_NAME, cookieOptions());
    }
    throw error;
  }
});

const postLogout = controllerHandler('auth.logout', async (req, res) => {
  const body = refreshBodySchema.parse(req.body ?? {});
  const header = req.headers.authorization;
  await logout({
    refreshToken: readCookie(req) ?? body.refreshToken,
    accessToken: header?.startsWith(BEARER_PREFIX) ? header.slice(BEARER_PREFIX.length).trim() : undefined,
  });
  res.clearCookie(REFRESH_COOKIE_NAME, cookieOptions());
  sendNoContent(res);
});

const getMe = controllerHandler('auth.me', async (req, res) => {
  sendSuccess(res, await getSessionProfile(getAuth(req).user.id));
});

module.exports = {
  postLogin,
  postMfaVerify,
  postRefresh,
  postLogout,
  getMe,
};
