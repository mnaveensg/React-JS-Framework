'use strict';

const { randomInt } = require('node:crypto');
const { MFA_RECOVERY_CODE_COUNT } = require('../../config/constants');
const { env } = require('../../config/env');
const { hmacSha256Hex } = require('../../utils/text');

// No I, O, 0 or 1: codes are read from paper and typed by hand.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const GROUPS = 3;
const GROUP_LENGTH = 4;

const generateCode = () =>
  Array.from({ length: GROUPS }, () => Array.from({ length: GROUP_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')).join('-');

const generateRecoveryCodes = (count = MFA_RECOVERY_CODE_COUNT) => Array.from({ length: count }, generateCode);

/** Dashes, spaces and case are ignored so a code typed from paper still matches. */
const normalizeRecoveryCode = (code) => code.replace(/[^a-z0-9]/gi, '').toUpperCase();

// Keyed so a leaked table alone cannot be brute-forced offline.
const hashRecoveryCode = (code) => hmacSha256Hex(env.JWT_REFRESH_SECRET, `mfa-recovery:${normalizeRecoveryCode(code)}`);

module.exports = {
  generateRecoveryCodes,
  normalizeRecoveryCode,
  hashRecoveryCode,
};
