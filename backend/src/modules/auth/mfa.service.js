'use strict';

const { ACCESS_LEVELS, MFA_PRIVILEGED_SCREENS } = require('../../config/constants');
const { env } = require('../../config/env');
const { AppError, ERROR_CODES } = require('../../utils/AppError');
const { isUniqueViolation } = require('../../db/errors');
const { getRoleAccess, hasAccess } = require('../authz/authz.service');

const { generateRecoveryCodes, hashRecoveryCode } = require('./mfa.codes');
const { verifyGoogleCredential } = require('./mfa.google');
const { consumeRecoveryCode, findMfaEnrolment, insertMfaEnrolment } = require('./mfa.repository');

/** What the second factor of this request will do once the database transaction runs. */

const invalid = (message = 'Verification failed') => AppError.unauthorized(message, ERROR_CODES.mfaInvalid);

/** MFA exists only with a database: the in-memory demo mode has nowhere to keep enrolments. */
const isMfaRequired = async (user) => {
  if (!env.DB_ENABLED || env.MFA_ENFORCEMENT === 'off') return false;
  if (env.MFA_ENFORCEMENT === 'all') return true;
  const { permissions } = await getRoleAccess(user.roleId);
  return MFA_PRIVILEGED_SCREENS.some((screen) => hasAccess(permissions, screen, ACCESS_LEVELS.write));
};

const isMfaEnrolled = async (userId) => (await findMfaEnrolment(userId)) !== null;

/** Network and read-only work (Google verification) happens here, before any transaction is opened. */
const planSecondFactor = async (user, input, expectedNonce) => {
  const enrolment = await findMfaEnrolment(user.id);

  if (input.recoveryCode) {
    if (!enrolment) throw invalid();
    return { mode: 'recovery', codeHash: hashRecoveryCode(input.recoveryCode) };
  }

  const identity = await verifyGoogleCredential(input.googleCredential ?? '');
  if (identity.nonce !== expectedNonce) throw invalid('The Google response does not belong to this sign-in');
  if (enrolment) {
    if (enrolment.googleSub !== identity.sub) throw invalid('This is not the Google account linked to your user');
    return { mode: 'login' };
  }
  if (env.MFA_REQUIRE_EMAIL_MATCH && identity.email !== user.email.toLowerCase()) {
    throw invalid('The Google account email must match your registered email');
  }
  return { mode: 'enrol', google: { googleSub: identity.sub, googleEmail: identity.email } };
};

/** Runs inside the sign-in transaction. Returns the plain recovery codes only when this call enrolled the user. */
const commitSecondFactor = async (userId, plan, tx) => {
  if (plan.mode === 'recovery') {
    if (!(await consumeRecoveryCode(userId, plan.codeHash, tx))) throw invalid();
    return undefined;
  }
  if (plan.mode === 'enrol') {
    const codes = generateRecoveryCodes();
    try {
      await insertMfaEnrolment(userId, plan.google, codes.map(hashRecoveryCode), tx);
    } catch (error) {
      if (isUniqueViolation(error)) throw invalid('This Google account is already linked to another user');
      throw error;
    }
    return codes;
  }
  return undefined;
};

module.exports = {
  isMfaRequired,
  isMfaEnrolled,
  planSecondFactor,
  commitSecondFactor,
};
