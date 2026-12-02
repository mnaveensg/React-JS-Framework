'use strict';

const { env } = require('../../config/env');
const { execute, p, query } = require('../../db/database');
const { memoryStore } = require('../../db/memoryStore');

const SQL = {
  role: `SELECT RoleId AS id, RoleName AS name, IsSystem AS isSystem FROM dbo.Roles WHERE RoleId = @roleId AND IsDeleted = 0`,

  matrix: `
    SELECT s.ScreenId AS screenId, s.ScreenKey AS screenKey, s.NameKey AS nameKey, s.MenuGroup AS menuGroup,
           s.SortOrder AS sortOrder,
           CAST(ISNULL(a.CanRead, 0) AS BIT) AS canRead, CAST(ISNULL(a.CanWrite, 0) AS BIT) AS canWrite
    FROM dbo.Screens s
    LEFT JOIN dbo.RoleScreenAccess a ON a.ScreenId = s.ScreenId AND a.RoleId = @roleId
    WHERE s.IsActive = 1
    ORDER BY s.SortOrder`,

  deleteForRole: `DELETE FROM dbo.RoleScreenAccess WHERE RoleId = @roleId`,

  // Set-based insert from one JSON document: a single round trip regardless of the number of screens.
  insertFromJson: `
    INSERT INTO dbo.RoleScreenAccess (RoleId, ScreenId, CanRead, CanWrite, UpdatedBy)
    SELECT @roleId, s.ScreenId, 1, j.canWrite, @actor
    FROM OPENJSON(@payload) WITH (screenId INT '$.screenId', canRead BIT '$.canRead', canWrite BIT '$.canWrite') AS j
    JOIN dbo.Screens s ON s.ScreenId = j.screenId AND s.IsActive = 1
    WHERE j.canRead = 1 OR j.canWrite = 1`,
};

const findAccessRole = async (roleId, tx) => {
  if (!env.DB_ENABLED) {
    const role = memoryStore.roles.find((item) => item.id === roleId && !item.isDeleted);
    return role ? { id: role.id, name: role.name, isSystem: role.isSystem } : null;
  }
  const rows = await query(SQL.role, { roleId: p.int(roleId) }, tx);
  return rows[0] ?? null;
};

const listScreenAccess = async (roleId, tx) => {
  if (!env.DB_ENABLED) {
    const grants = new Map((memoryStore.screenAccess.get(roleId) ?? []).map((item) => [item.screenId, item]));
    return memoryStore.screens.map((screen) => ({
      ...screen,
      screenId: screen.id,
      canRead: grants.get(screen.id)?.canRead ?? false,
      canWrite: grants.get(screen.id)?.canWrite ?? false,
    }));
  }
  return query(SQL.matrix, { roleId: p.int(roleId) }, tx);
};

const replaceScreenAccess = async (roleId, permissions, actor, tx) => {
  if (!env.DB_ENABLED) {
    memoryStore.screenAccess.set(
      roleId,
      permissions.filter((item) => item.canRead || item.canWrite).map((item) => ({ ...item })),
    );
    return;
  }
  await execute(SQL.deleteForRole, { roleId: p.int(roleId) }, tx);
  await execute(
    SQL.insertFromJson,
    { roleId: p.int(roleId), payload: p.textMax(JSON.stringify(permissions)), actor: p.text(actor, 100) },
    tx,
  );
};

module.exports = {
  findAccessRole,
  listScreenAccess,
  replaceScreenAccess,
};
