'use strict';

const { Router } = require('express');
const { authLimiter } = require('../../middleware/rateLimiters');
const { getMe, postLogin, postLogout, postMfaVerify, postRefresh } = require('./auth.controller');

/** Reachable without a session so a client can establish or recover one. Mounted before the main router's authenticate. */
const authPublicRouter = Router();

authPublicRouter.post('/login', authLimiter, postLogin);
authPublicRouter.post('/mfa/verify', authLimiter, postMfaVerify);
authPublicRouter.post('/refresh', authLimiter, postRefresh);
authPublicRouter.post('/logout', authLimiter, postLogout);

/** Needs an authenticated session; mounted after the main router applies `authenticate`. */
const authProtectedRouter = Router();

authProtectedRouter.get('/me', getMe);

module.exports = {
  authPublicRouter,
  authProtectedRouter,
};
