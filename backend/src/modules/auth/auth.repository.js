'use strict';

const { execute, p, query } = require('../../db/database');

const SQL = {
  userForLogin: `
    SELECT u.UserId AS id, u.Username AS username, u.Email AS email, u.RoleId AS roleId, u.PasswordHash AS passwordHash,
           u.IsActive AS isActive, r.IsActive AS roleIsActive
    FROM dbo.Users u
    JOIN dbo.Roles r ON r.RoleId = u.RoleId
    WHERE u.Username = @username AND u.IsDeleted = 0`,

  touchLastLogin: `UPDATE dbo.Users SET LastLoginAt = SYSUTCDATETIME() WHERE UserId = @userId`,

  insertRefreshToken: `
    INSERT INTO dbo.RefreshTokens (TokenId, FamilyId, UserId, TokenHash, ExpiresAt, FamilyCreatedAt, IpAddress, UserAgent)
    VALUES (@tokenId, @familyId, @userId, @tokenHash, @expiresAt, @familyCreatedAt, @ipAddress, @userAgent)`,

  findRefreshToken: `
    SELECT TokenId AS tokenId, FamilyId AS familyId, UserId AS userId, TokenHash AS tokenHash,
           ExpiresAt AS expiresAt, FamilyCreatedAt AS familyCreatedAt,
           RevokedAt AS revokedAt, RevokedReason AS revokedReason
    FROM dbo.RefreshTokens
    WHERE TokenId = @tokenId`,

  // Compare-and-set: only one concurrent caller can rotate a given token.
  rotateRefreshToken: `
    UPDATE dbo.RefreshTokens
    SET RevokedAt = SYSUTCDATETIME(), RevokedReason = @reason, ReplacedByTokenId = @replacedBy
    WHERE TokenId = @tokenId AND RevokedAt IS NULL`,

  revokeFamily: `
    UPDATE dbo.RefreshTokens
    SET RevokedAt = SYSUTCDATETIME(), RevokedReason = @reason
    WHERE FamilyId = @familyId AND RevokedAt IS NULL`,

  revokeUserTokens: `
    UPDATE dbo.RefreshTokens
    SET RevokedAt = SYSUTCDATETIME(), RevokedReason = @reason
    WHERE UserId = @userId AND RevokedAt IS NULL`,

  purgeExpired: `DELETE TOP (@batch) FROM dbo.RefreshTokens WHERE ExpiresAt < @cutoff`,
};

const findUserForLogin = async (username) => {
  const rows = await query(SQL.userForLogin, { username: p.text(username, 100) });
  return rows[0] ?? null;
};

const touchLastLogin = (userId, tx) => execute(SQL.touchLastLogin, { userId: p.int(userId) }, tx);

const insertRefreshToken = (token, tx) =>
  execute(
    SQL.insertRefreshToken,
    {
      tokenId: p.guid(token.tokenId),
      familyId: p.guid(token.familyId),
      userId: p.int(token.userId),
      tokenHash: p.char(token.tokenHash, 64),
      expiresAt: p.dateTime(token.expiresAt),
      familyCreatedAt: p.dateTime(token.familyCreatedAt),
      ipAddress: p.text(token.ipAddress, 45),
      userAgent: p.text(token.userAgent?.slice(0, 300) ?? null, 300),
    },
    tx,
  );

const findRefreshToken = async (tokenId) => {
  const rows = await query(SQL.findRefreshToken, { tokenId: p.guid(tokenId) });
  return rows[0] ?? null;
};

/** Returns 1 when this caller won the rotation, 0 when another request already rotated or revoked the token. */
const rotateRefreshToken = (tokenId, replacedBy, reason, tx) =>
  execute(SQL.rotateRefreshToken, { tokenId: p.guid(tokenId), replacedBy: p.guid(replacedBy), reason: p.text(reason, 30) }, tx);

const revokeTokenFamily = (familyId, reason, tx) =>
  execute(SQL.revokeFamily, { familyId: p.guid(familyId), reason: p.text(reason, 30) }, tx);

const revokeUserTokens = (userId, reason, tx) => execute(SQL.revokeUserTokens, { userId: p.int(userId), reason: p.text(reason, 30) }, tx);

const purgeExpiredRefreshTokens = (cutoff, batch) => execute(SQL.purgeExpired, { cutoff: p.dateTime(cutoff), batch: p.int(batch) });

module.exports = {
  findUserForLogin,
  touchLastLogin,
  insertRefreshToken,
  findRefreshToken,
  rotateRefreshToken,
  revokeTokenFamily,
  revokeUserTokens,
  purgeExpiredRefreshTokens,
};
