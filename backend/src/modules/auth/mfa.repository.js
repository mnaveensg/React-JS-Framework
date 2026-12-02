'use strict';

const { env } = require('../../config/env');
const { execute, p, query } = require('../../db/database');

const SQL = {
  find: `SELECT GoogleSub AS googleSub, GoogleEmail AS googleEmail FROM dbo.UserMfa WHERE UserId = @userId`,

  insert: `INSERT INTO dbo.UserMfa (UserId, GoogleSub, GoogleEmail) VALUES (@userId, @googleSub, @googleEmail)`,

  delete: `DELETE FROM dbo.UserMfa WHERE UserId = @userId`,

  // Set-based: one round trip for all codes.
  insertCodes: `
    INSERT INTO dbo.MfaRecoveryCodes (UserId, CodeHash)
    SELECT @userId, j.value FROM OPENJSON(@payload) AS j`,

  deleteCodes: `DELETE FROM dbo.MfaRecoveryCodes WHERE UserId = @userId`,

  // Compare-and-set: a code can be spent exactly once even if two requests race.
  consumeCode: `
    UPDATE dbo.MfaRecoveryCodes SET UsedAt = SYSUTCDATETIME()
    WHERE UserId = @userId AND CodeHash = @codeHash AND UsedAt IS NULL`,
};

const findMfaEnrolment = async (userId) => {
  if (!env.DB_ENABLED) return null;
  const rows = await query(SQL.find, { userId: p.int(userId) });
  return rows[0] ?? null;
};

/** Stores the Google link and a fresh set of recovery codes (hashes) in the caller's transaction. */
const insertMfaEnrolment = async (userId, google, codeHashes, tx) => {
  await execute(
    SQL.insert,
    { userId: p.int(userId), googleSub: p.text(google.googleSub, 64), googleEmail: p.text(google.googleEmail, 256) },
    tx,
  );
  await execute(SQL.insertCodes, { userId: p.int(userId), payload: p.textMax(JSON.stringify(codeHashes)) }, tx);
};

const deleteMfaEnrolment = async (userId, tx) => {
  if (!env.DB_ENABLED) return 0;
  await execute(SQL.deleteCodes, { userId: p.int(userId) }, tx);
  return execute(SQL.delete, { userId: p.int(userId) }, tx);
};

/** Returns true when the code existed and had not been used yet. */
const consumeRecoveryCode = async (userId, codeHash, tx) =>
  (await execute(SQL.consumeCode, { userId: p.int(userId), codeHash: p.char(codeHash, 64) }, tx)) === 1;

module.exports = {
  findMfaEnrolment,
  insertMfaEnrolment,
  deleteMfaEnrolment,
  consumeRecoveryCode,
};
