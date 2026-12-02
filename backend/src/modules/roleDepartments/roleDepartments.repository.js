'use strict';

const { env } = require('../../config/env');
const { execute, p, query } = require('../../db/database');
const { memoryDuplicateError } = require('../../db/errors');
const { getMemoryRoleDepartmentView, memoryPage, memoryStore, nextMemoryId, refreshMemoryCounts } = require('../../db/memoryStore');
const { toPrefixPattern } = require('../../utils/text');

const SELECT_COLUMNS = `
  rd.RoleDepartmentId AS id,
  rd.RoleId AS roleId, r.RoleName AS roleName,
  rd.DepartmentId AS departmentId, d.DepartmentName AS departmentName,
  (SELECT COUNT(*) FROM dbo.Users u
    WHERE u.RoleId = rd.RoleId AND u.DepartmentId = rd.DepartmentId AND u.IsDeleted = 0) AS userCount,
  rd.CreatedBy AS createdBy, rd.CreatedAt AS createdAt`;

const FROM_CLAUSE = `
  FROM dbo.RoleDepartments rd
  JOIN dbo.Roles r ON r.RoleId = rd.RoleId
  JOIN dbo.Departments d ON d.DepartmentId = rd.DepartmentId`;

const LIST_FILTER = `
  (@roleId IS NULL OR rd.RoleId = @roleId)
  AND (@departmentId IS NULL OR rd.DepartmentId = @departmentId)
  AND (@search IS NULL OR r.RoleName LIKE @search ESCAPE '\\' OR d.DepartmentName LIKE @search ESCAPE '\\')`;

const SQL = {
  list: `
    SELECT TOP (@limit) ${SELECT_COLUMNS} ${FROM_CLAUSE}
    WHERE ${LIST_FILTER} AND (@cursor IS NULL OR rd.RoleDepartmentId < @cursor)
    ORDER BY rd.RoleDepartmentId DESC
    OPTION (RECOMPILE)`,

  count: `SELECT COUNT(*) AS total ${FROM_CLAUSE} WHERE ${LIST_FILTER} OPTION (RECOMPILE)`,

  findById: `SELECT ${SELECT_COLUMNS} ${FROM_CLAUSE} WHERE rd.RoleDepartmentId = @id`,

  // Inserts nothing (and returns no row) when the role or department does not exist or was deleted.
  insert: `
    INSERT INTO dbo.RoleDepartments (RoleId, DepartmentId, CreatedBy)
    OUTPUT inserted.RoleDepartmentId AS id
    SELECT r.RoleId, d.DepartmentId, @actor
    FROM dbo.Roles r
    CROSS JOIN dbo.Departments d
    WHERE r.RoleId = @roleId AND r.IsDeleted = 0 AND d.DepartmentId = @departmentId AND d.IsDeleted = 0`,

  delete: `DELETE FROM dbo.RoleDepartments WHERE RoleDepartmentId = @id`,

  exists: `
    SELECT COUNT(*) AS total FROM dbo.RoleDepartments
    WHERE RoleId = @roleId AND DepartmentId = @departmentId`,
};

const searchParam = (filters) => p.text(filters.search ? toPrefixPattern(filters.search) : null, 102);

const filterParams = (filters) => ({
  roleId: p.int(filters.roleId ?? null),
  departmentId: p.int(filters.departmentId ?? null),
  search: searchParam(filters),
});

const memoryMatchingMappings = (filters) => {
  const search = filters.search?.toLowerCase();
  return memoryStore.roleDepartments
    .map(getMemoryRoleDepartmentView)
    .filter((item) => filters.roleId === undefined || item.roleId === filters.roleId)
    .filter((item) => filters.departmentId === undefined || item.departmentId === filters.departmentId)
    .filter((item) => !search || item.roleName.toLowerCase().startsWith(search) || item.departmentName.toLowerCase().startsWith(search));
};

const listRoleDepartments = (filters) => {
  if (!env.DB_ENABLED)
    return Promise.resolve(
      memoryPage(
        memoryMatchingMappings(filters).sort((a, b) => b.id - a.id),
        filters,
      ),
    );
  return query(SQL.list, {
    ...filterParams(filters),
    cursor: p.int(filters.cursor ?? null),
    limit: p.int(filters.limit + 1),
  });
};

const countRoleDepartments = async (filters) => {
  if (!env.DB_ENABLED) return memoryMatchingMappings(filters).length;
  const rows = await query(SQL.count, filterParams(filters));
  return rows[0]?.total ?? 0;
};

const findRoleDepartmentById = async (id, tx) => {
  if (!env.DB_ENABLED) {
    const mapping = memoryStore.roleDepartments.find((item) => item.id === id);
    return mapping ? getMemoryRoleDepartmentView(mapping) : null;
  }
  const rows = await query(SQL.findById, { id: p.int(id) }, tx);
  return rows[0] ?? null;
};

const insertRoleDepartment = async (input, actor, tx) => {
  if (!env.DB_ENABLED) {
    const roleExists = memoryStore.roles.some((role) => role.id === input.roleId && !role.isDeleted);
    const departmentExists = memoryStore.departments.some((department) => department.id === input.departmentId && !department.isDeleted);
    if (!roleExists || !departmentExists) return null;
    if (memoryStore.roleDepartments.some((mapping) => mapping.roleId === input.roleId && mapping.departmentId === input.departmentId)) {
      throw memoryDuplicateError('Duplicate role-department mapping');
    }
    const id = nextMemoryId('roleDepartment');
    memoryStore.roleDepartments.push({ id, ...input, createdBy: actor, createdAt: new Date() });
    refreshMemoryCounts();
    return id;
  }
  const rows = await query(
    SQL.insert,
    { roleId: p.int(input.roleId), departmentId: p.int(input.departmentId), actor: p.text(actor, 100) },
    tx,
  );
  return rows[0]?.id ?? null;
};

const deleteRoleDepartment = async (id, tx) => {
  if (!env.DB_ENABLED) {
    const countBefore = memoryStore.roleDepartments.length;
    memoryStore.roleDepartments = memoryStore.roleDepartments.filter((mapping) => mapping.id !== id);
    refreshMemoryCounts();
    return countBefore - memoryStore.roleDepartments.length;
  }
  return execute(SQL.delete, { id: p.int(id) }, tx);
};

const isRoleMappedToDepartment = async (roleId, departmentId, tx) => {
  if (!env.DB_ENABLED) {
    return memoryStore.roleDepartments.some((mapping) => mapping.roleId === roleId && mapping.departmentId === departmentId);
  }
  const rows = await query(SQL.exists, { roleId: p.int(roleId), departmentId: p.int(departmentId) }, tx);
  return (rows[0]?.total ?? 0) > 0;
};

module.exports = {
  listRoleDepartments,
  countRoleDepartments,
  findRoleDepartmentById,
  insertRoleDepartment,
  deleteRoleDepartment,
  isRoleMappedToDepartment,
};
