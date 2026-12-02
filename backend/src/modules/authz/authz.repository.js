'use strict';

const { p, query } = require('../../db/database');

const SQL = {
  authUser: `
    SELECT
      u.UserId AS id, u.Username AS username, u.FullName AS fullName, u.Email AS email,
      u.RoleId AS roleId, r.RoleName AS roleName,
      u.DepartmentId AS departmentId, d.DepartmentName AS departmentName,
      CAST(u.IsActive AS BIT) AS isActive
    FROM dbo.Users u
    JOIN dbo.Roles r ON r.RoleId = u.RoleId
    JOIN dbo.Departments d ON d.DepartmentId = u.DepartmentId
    WHERE u.UserId = @userId AND u.IsDeleted = 0`,

  roleScreens: `
    SELECT
      s.ScreenKey AS screenKey, s.NameKey AS nameKey, s.Route AS route, s.MenuGroup AS menuGroup,
      s.SortOrder AS sortOrder, a.CanRead AS canRead, a.CanWrite AS canWrite
    FROM dbo.RoleScreenAccess a
    JOIN dbo.Screens s ON s.ScreenId = a.ScreenId
    WHERE a.RoleId = @roleId AND a.CanRead = 1 AND s.IsActive = 1
    ORDER BY s.SortOrder`,

  roleIsActive: `SELECT IsActive AS isActive FROM dbo.Roles WHERE RoleId = @roleId AND IsDeleted = 0`,
};

const findAuthUser = async (userId) => {
  const rows = await query(SQL.authUser, { userId: p.int(userId) });
  return rows[0] ?? null;
};

const findRoleScreens = (roleId) => query(SQL.roleScreens, { roleId: p.int(roleId) });

const findRoleIsActive = async (roleId) => {
  const rows = await query(SQL.roleIsActive, { roleId: p.int(roleId) });
  return rows[0]?.isActive ?? false;
};

module.exports = {
  findAuthUser,
  findRoleScreens,
  findRoleIsActive,
};
