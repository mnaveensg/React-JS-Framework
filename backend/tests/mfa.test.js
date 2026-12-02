import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { MFA_RECOVERY_CODE_COUNT } = require('../src/config/constants');
const { mfaVerifyBodySchema } = require('../src/modules/auth/auth.schemas');
const { generateRecoveryCodes, hashRecoveryCode, normalizeRecoveryCode } = require('../src/modules/auth/mfa.codes');
const { isMfaRequired } = require('../src/modules/auth/mfa.service');
const { ERROR_CODES } = require('../src/utils/AppError');
const { signAccessToken, signMfaChallengeToken, verifyAccessToken, verifyMfaChallengeToken } = require('../src/utils/tokens');
const { newId } = require('../src/utils/text');

const codeOf = (action) => {
  try {
    action();
  } catch (error) {
    return error.code;
  }
  return undefined;
};

describe('recovery codes', () => {
  it('generates the configured number of unique, hand-typable codes', () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(MFA_RECOVERY_CODE_COUNT);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  });

  it('matches regardless of case, dashes and spaces', () => {
    const [code = ''] = generateRecoveryCodes(1);
    expect(normalizeRecoveryCode(code.toLowerCase().replaceAll('-', ' '))).toBe(code.replaceAll('-', ''));
    expect(hashRecoveryCode(code.toLowerCase())).toBe(hashRecoveryCode(code));
  });

  it('hashes different codes differently and never stores the code itself', () => {
    const [first = '', second = ''] = generateRecoveryCodes(2);
    expect(hashRecoveryCode(first)).not.toBe(hashRecoveryCode(second));
    expect(hashRecoveryCode(first)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('sign-in challenge token', () => {
  it('round-trips the user it was issued for', () => {
    const { token } = signMfaChallengeToken({ userId: 5, username: 'jane' });
    const { token: signed, nonce } = signMfaChallengeToken({ userId: 5, username: 'jane' });
    expect(token).not.toBe(signed);
    expect(verifyMfaChallengeToken(signed)).toMatchObject({ userId: 5, username: 'jane', nonce });
  });

  it('cannot be used as an access token', () => {
    const { token } = signMfaChallengeToken({ userId: 5, username: 'jane' });
    expect(codeOf(() => verifyAccessToken(token))).toBe(ERROR_CODES.tokenInvalid);
  });

  it('cannot be forged from an access token', () => {
    const { token } = signAccessToken({ userId: 5, username: 'jane', sessionId: newId() });
    expect(codeOf(() => verifyMfaChallengeToken(token))).toBe(ERROR_CODES.mfaChallengeInvalid);
  });

  it('rejects tampered tokens', () => {
    const { token } = signMfaChallengeToken({ userId: 5, username: 'jane' });
    expect(codeOf(() => verifyMfaChallengeToken(`${token}x`))).toBe(ERROR_CODES.mfaChallengeInvalid);
  });
});

describe('mfaVerifyBodySchema', () => {
  const mfaToken = 'a'.repeat(40);
  const googleCredential = 'g'.repeat(40);

  it('accepts exactly one factor', () => {
    expect(mfaVerifyBodySchema.safeParse({ mfaToken, googleCredential }).success).toBe(true);
    expect(mfaVerifyBodySchema.safeParse({ mfaToken, recoveryCode: 'ABCD-EFGH-JKLM' }).success).toBe(true);
  });

  it('rejects none or both', () => {
    expect(mfaVerifyBodySchema.safeParse({ mfaToken }).success).toBe(false);
    expect(mfaVerifyBodySchema.safeParse({ mfaToken, googleCredential, recoveryCode: 'ABCD-EFGH-JKLM' }).success).toBe(false);
  });
});

describe('isMfaRequired', () => {
  it('never applies without a database (demo mode)', async () => {
    await expect(isMfaRequired({ roleId: 1 })).resolves.toBe(false);
  });
});
