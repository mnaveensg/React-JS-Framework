'use strict';

const { MAX_OPTIONS } = require('../../config/constants');
const { env } = require('../../config/env');
const { execute, p, query } = require('../../db/database');
const { memoryDuplicateError } = require('../../db/errors');
const { memoryNameMatches, memoryPage, memoryStore, nextMemoryId, refreshMemoryCounts } = require('../../db/memoryStore');

const { toPrefixPattern } = require('../../utils/text');

const SELECT_COLUMNS = `
  r.RoleId AS id, r.RoleName AS name, r.Description AS description, r.IsActive AS isActive, r.IsSystem AS isSystem,
  (SELECT COUNT(*) FROM dbo.Users u WHERE u.RoleId = r.RoleId AND u.IsDeleted = 0) AS userCount,
  (SELECT COUNT(*) FROM dbo.RoleDepartments rd WHERE rd.RoleId = r.RoleId) AS departmentCount,
  r.CreatedBy AS createdBy, r.CreatedAt AS createdAt, r.UpdatedBy AS updatedBy, r.UpdatedAt AS updatedAt`;

const LIST_FILTER = `
  r.IsDeleted = 0
  AND (@search IS NULL OR r.RoleName LIKE @search ESCAPE '\\')`;

const SQL = {
  list: `
    SELECT TOP (@limit) ${SELECT_COLUMNS}
    FROM dbo.Roles r
    WHERE ${LIST_FILTER} AND (@cursor IS NULL OR r.RoleId < @cursor)
    ORDER BY r.RoleId DESC
    OPTION (RECOMPILE)`,

  count: `SELECT COUNT(*) AS total FROM dbo.Roles r WHERE ${LIST_FILTER} OPTION (RECOMPILE)`,

  findById: `SELECT ${SELECT_COLUMNS} FROM dbo.Roles r WHERE r.RoleId = @id AND r.IsDeleted = 0`,

  options: `
    SELECT TOP (${MAX_OPTIONS}) r.RoleId AS id, r.RoleName AS name
    FROM dbo.Roles r
    WHERE r.IsDeleted = 0 AND r.IsActive = 1
      AND (@departmentId IS NULL OR EXISTS (
        SELECT 1 FROM dbo.RoleDepartments rd WHERE rd.RoleId = r.RoleId AND rd.DepartmentId = @departmentId))
    ORDER BY r.RoleName
    OPTION (RECOMPILE)`,

  insert: `
    INSERT INTO dbo.Roles (RoleName, Description, IsActive, CreatedBy)
    OUTPUT inserted.RoleId AS id
    VALUES (@name, @description, @isActive, @actor)`,

  update: `
    UPDATE dbo.Roles
    SET RoleName = @name, Description = @description, IsActive = @isActive,
        UpdatedBy = @actor, UpdatedAt = SYSUTCDATETIME()
    WHERE RoleId = @id AND IsDeleted = 0`,

  softDelete: `
    UPDATE dbo.Roles
    SET IsDeleted = 1, IsActive = 0, DeletedBy = @actor, DeletedAt = SYSUTCDATETIME()
    WHERE RoleId = @id AND IsDeleted = 0`,

  deleteMappings: `DELETE FROM dbo.RoleDepartments WHERE RoleId = @id`,
  deleteAccess: `DELETE FROM dbo.RoleScreenAccess WHERE RoleId = @id`,
};

const searchParam = (filters) => p.text(filters.search ? toPrefixPattern(filters.search) : null, 102);

const memoryMatchingRoles = (filters) =>
  memoryStore.roles.filter((role) => !role.isDeleted && memoryNameMatches(role.name, filters.search));

const listRoles = (filters) => {
  if (!env.DB_ENABLED)
    return Promise.resolve(
      memoryPage(
        memoryMatchingRoles(filters).sort((a, b) => b.id - a.id),
        filters,
      ),
    );
  return query(SQL.list, {
    cursor: p.int(filters.cursor ?? null),
    limit: p.int(filters.limit + 1),
    search: searchParam(filters),
  });
};

const countRoles = async (filters) => {
  if (!env.DB_ENABLED) return memoryMatchingRoles(filters).length;
  const rows = await query(SQL.count, { search: searchParam(filters) });
  return rows[0]?.total ?? 0;
};

const findRoleById = async (id, tx) => {
  if (!env.DB_ENABLED) {
    const role = memoryStore.roles.find((item) => item.id === id && !item.isDeleted);
    return role ? { ...role } : null;
  }
  const rows = await query(SQL.findById, { id: p.int(id) }, tx);
  return rows[0] ?? null;
};

const listRoleOptions = (departmentId) => {
  if (!env.DB_ENABLED) {
    const options = memoryStore.roles
      .filter(
        (role) =>
          role.isActive &&
          !role.isDeleted &&
          (departmentId === undefined ||
            memoryStore.roleDepartments.some((mapping) => mapping.roleId === role.id && mapping.departmentId === departmentId)),
      )
      .slice(0, MAX_OPTIONS)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(({ id, name }) => ({ id, name }));
    return Promise.resolve(options);
  }
  return query(SQL.options, { departmentId: p.int(departmentId ?? null) });
};

const insertRole = async (input, actor, tx) => {
  if (!env.DB_ENABLED) {
    if (memoryStore.roles.some((role) => !role.isDeleted && role.name.toLowerCase() === input.name.toLowerCase()))
      throw memoryDuplicateError('Duplicate role');
    const id = nextMemoryId('role');
    memoryStore.roles.push({
      id,
      ...input,
      isSystem: false,
      userCount: 0,
      departmentCount: 0,
      createdBy: actor,
      createdAt: new Date(),
      updatedBy: null,
      updatedAt: null,
      isDeleted: false,
    });
    memoryStore.screenAccess.set(
      id,
      memoryStore.screens.map((screen) => ({ screenId: screen.id, canRead: false, canWrite: false })),
    );
    return id;
  }
  const rows = await query(
    SQL.insert,
    {
      name: p.text(input.name, 100),
      description: p.text(input.description, 500),
      isActive: p.bit(input.isActive),
      actor: p.text(actor, 100),
    },
    tx,
  );
  return rows[0].id;
};

const updateRole = async (id, input, actor, tx) => {
  if (!env.DB_ENABLED) {
    const role = memoryStore.roles.find((item) => item.id === id && !item.isDeleted);
    if (!role) return 0;
    if (memoryStore.roles.some((item) => item.id !== id && !item.isDeleted && item.name.toLowerCase() === input.name.toLowerCase()))
      throw memoryDuplicateError('Duplicate role');
    Object.assign(role, { ...input, updatedBy: actor, updatedAt: new Date() });
    refreshMemoryCounts();
    return 1;
  }
  return execute(
    SQL.update,
    {
      id: p.int(id),
      name: p.text(input.name, 100),
      description: p.text(input.description, 500),
      isActive: p.bit(input.isActive),
      actor: p.text(actor, 100),
    },
    tx,
  );
};

const softDeleteRole = async (id, actor, tx) => {
  if (!env.DB_ENABLED) {
    const role = memoryStore.roles.find((item) => item.id === id && !item.isDeleted);
    if (!role) return 0;
    Object.assign(role, { isDeleted: true, isActive: false, updatedBy: actor, updatedAt: new Date() });
    memoryStore.screenAccess.delete(id);
    return 1;
  }
  return execute(SQL.softDelete, { id: p.int(id), actor: p.text(actor, 100) }, tx);
};

const deleteRoleMappings = async (id, tx) => {
  if (!env.DB_ENABLED) {
    memoryStore.roleDepartments = memoryStore.roleDepartments.filter((mapping) => mapping.roleId !== id);
    refreshMemoryCounts();
    return 1;
  }
  return execute(SQL.deleteMappings, { id: p.int(id) }, tx);
};

const deleteRoleAccess = async (id, tx) => {
  if (!env.DB_ENABLED) {
    memoryStore.screenAccess.delete(id);
    return 1;
  }
  return execute(SQL.deleteAccess, { id: p.int(id) }, tx);
};

module.exports = {
  listRoles,
  countRoles,
  findRoleById,
  listRoleOptions,
  insertRole,
  updateRole,
  softDeleteRole,
  deleteRoleMappings,
  deleteRoleAccess,
};
