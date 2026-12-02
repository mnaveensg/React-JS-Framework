'use strict';

const { z } = require('zod');

const loginBodySchema = z.object({
  username: z.string().trim().min(1).max(100),
  // No complexity rules here: login must accept whatever was stored, policy applies when passwords are set.
  password: z.string().min(1).max(128),
});

// Browsers send the refresh token as an httpOnly cookie; API clients may send it in the body instead.
const refreshBodySchema = z.object({ refreshToken: z.string().min(20).max(4096).optional() });

// Exactly one second factor per request: a Google ID token (sign-in or enrolment) or a recovery code.
const mfaVerifyBodySchema = z
  .object({
    mfaToken: z.string().min(20).max(4096),
    googleCredential: z.string().min(20).max(8192).optional(),
    recoveryCode: z.string().trim().min(8).max(32).optional(),
  })
  .refine((body) => Boolean(body.googleCredential) !== Boolean(body.recoveryCode), {
    message: 'Send either googleCredential or recoveryCode',
  });

module.exports = {
  loginBodySchema,
  refreshBodySchema,
  mfaVerifyBodySchema,
};
