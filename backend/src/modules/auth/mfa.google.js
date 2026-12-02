'use strict';

const { OAuth2Client } = require('google-auth-library');
const { env } = require('../../config/env');
const { AppError, ERROR_CODES } = require('../../utils/AppError');

// Keeps Google's signing certificates cached between requests.
const client = new OAuth2Client();

/** Verifies a Google ID token (signature, expiry, issuer and that it was issued for this application). */
const verifyGoogleCredential = async (credential) => {
  try {
    const ticket = await client.verifyIdToken({ idToken: credential, audience: env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (payload?.sub && payload.email && payload.email_verified) {
      return { sub: payload.sub, email: payload.email.toLowerCase(), nonce: typeof payload.nonce === 'string' ? payload.nonce : undefined };
    }
  } catch {
    // Falls through: the caller must not learn why Google rejected the token.
  }
  throw AppError.unauthorized('Google verification failed', ERROR_CODES.mfaInvalid);
};

module.exports = {
  verifyGoogleCredential,
};
