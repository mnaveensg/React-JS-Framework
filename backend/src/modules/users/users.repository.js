'use strict';

const { env } = require('../../config/env');
const { execute, p, query } = require('../../db/database');
const { memoryDuplicateError } = require('../../db/errors');
const { getMemoryUserView, memoryPage, memoryStore, nextMemoryId, refreshMemoryCounts } = require('../../db/memoryStore');
const { toPrefixPattern } = require('../../utils/text');

const SELECT_COLUMNS = `
  u.UserId AS id, u.Username AS username, u.FullName AS fullName, u.Email AS email,
  u.DepartmentId AS departmentId, d.DepartmentName AS departmentName,
  u.RoleId AS roleId, r.RoleName AS roleName,
  u.IsActive AS isActive, u.LastLoginAt AS lastLoginAt,
  CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.UserMfa m WHERE m.UserId = u.UserId) THEN 1 ELSE 0 END AS BIT) AS mfaEnrolled,
  u.CreatedBy AS createdBy, u.CreatedAt AS createdAt, u.UpdatedBy AS updatedBy, u.UpdatedAt AS updatedAt`;

const FROM_CLAUSE = `
  FROM dbo.Users u
  JOIN dbo.Departments d ON d.DepartmentId = u.DepartmentId
  JOIN dbo.Roles r ON r.RoleId = u.RoleId`;

// Prefix LIKE (no leading wildcard) so the Username/FullName/Email indexes stay usable at 1M rows.
const LIST_FILTER = `
  u.IsDeleted = 0
  AND (@departmentId IS NULL OR u.DepartmentId = @departmentId)
  AND (@roleId IS NULL OR u.RoleId = @roleId)
  AND (@isActive IS NULL OR u.IsActive = @isActive)
  AND (@search IS NULL
       OR u.Username LIKE @search ESCAPE '\\'
       OR u.FullName LIKE @search ESCAPE '\\'
       OR u.Email LIKE @search ESCAPE '\\')`;

const SQL = {
  list: `
    SELECT TOP (@limit) ${SELECT_COLUMNS} ${FROM_CLAUSE}
    WHERE ${LIST_FILTER} AND (@cursor IS NULL OR u.UserId < @cursor)
    ORDER BY u.UserId DESC
    OPTION (RECOMPILE)`,

  count: `SELECT COUNT(*) AS total ${FROM_CLAUSE} WHERE ${LIST_FILTER} OPTION (RECOMPILE)`,

  findById: `SELECT ${SELECT_COLUMNS} ${FROM_CLAUSE} WHERE u.UserId = @id AND u.IsDeleted = 0`,

  insert: `
    INSERT INTO dbo.Users (Username, PasswordHash, FullName, Email, DepartmentId, RoleId, IsActive, CreatedBy)
    OUTPUT inserted.UserId AS id
    VALUES (@username, @passwordHash, @fullName, @email, @departmentId, @roleId, @isActive, @actor)`,

  update: `
    UPDATE dbo.Users
    SET FullName = @fullName, Email = @email, DepartmentId = @departmentId, RoleId = @roleId, IsActive = @isActive,
        PasswordHash = COALESCE(@passwordHash, PasswordHash),
        UpdatedBy = @actor, UpdatedAt = SYSUTCDATETIME()
    WHERE UserId = @id AND IsDeleted = 0`,

  softDelete: `
    UPDATE dbo.Users
    SET IsDeleted = 1, IsActive = 0, DeletedBy = @actor, DeletedAt = SYSUTCDATETIME()
    WHERE UserId = @id AND IsDeleted = 0`,
};

const filterParams = (filters) => ({
  departmentId: p.int(filters.departmentId ?? null),
  roleId: p.int(filters.roleId ?? null),
  isActive: p.bit(filters.isActive ?? null),
  search: p.text(filters.search ? toPrefixPattern(filters.search) : null, 102),
});

const memoryMatchingUsers = (filters) => {
  const search = filters.search?.toLowerCase();
  return memoryStore.users
    .filter((user) => !user.isDeleted)
    .filter((user) => filters.departmentId === undefined || user.departmentId === filters.departmentId)
    .filter((user) => filters.roleId === undefined || user.roleId === filters.roleId)
    .filter((user) => filters.isActive === undefined || user.isActive === filters.isActive)
    .filter((user) => !search || [user.username, user.fullName, user.email].some((value) => value.toLowerCase().startsWith(search)));
};

const listUsers = (filters) => {
  if (!env.DB_ENABLED) {
    const rows = memoryMatchingUsers(filters)
      .sort((left, right) => right.id - left.id)
      .map(getMemoryUserView);
    return Promise.resolve(memoryPage(rows, filters));
  }
  return query(SQL.list, {
    ...filterParams(filters),
    cursor: p.int(filters.cursor ?? null),
    limit: p.int(filters.limit + 1),
  });
};

const countUsers = async (filters) => {
  if (!env.DB_ENABLED) return memoryMatchingUsers(filters).length;
  const rows = await query(SQL.count, filterParams(filters));
  return rows[0]?.total ?? 0;
};

const findUserById = async (id, tx) => {
  if (!env.DB_ENABLED) {
    const user = memoryStore.users.find((item) => item.id === id && !item.isDeleted);
    return user ? getMemoryUserView(user) : null;
  }
  const rows = await query(SQL.findById, { id: p.int(id) }, tx);
  return rows[0] ?? null;
};

const insertUser = async (input, actor, tx) => {
  if (!env.DB_ENABLED) {
    const id = nextMemoryId('user');
    if (memoryStore.users.some((user) => !user.isDeleted && user.username.toLowerCase() === input.username.toLowerCase())) {
      throw memoryDuplicateError('Duplicate username');
    }
    memoryStore.users.push({
      id,
      ...input,
      lastLoginAt: null,
      createdBy: actor,
      createdAt: new Date(),
      updatedBy: null,
      updatedAt: null,
      isDeleted: false,
    });
    refreshMemoryCounts();
    return id;
  }
  const rows = await query(
    SQL.insert,
    {
      username: p.text(input.username, 100),
      passwordHash: p.text(input.passwordHash, 100),
      fullName: p.text(input.fullName, 150),
      email: p.text(input.email, 256),
      departmentId: p.int(input.departmentId),
      roleId: p.int(input.roleId),
      isActive: p.bit(input.isActive),
      actor: p.text(actor, 100),
    },
    tx,
  );
  return rows[0].id;
};

const updateUser = async (id, input, actor, tx) => {
  if (!env.DB_ENABLED) {
    const user = memoryStore.users.find((item) => item.id === id && !item.isDeleted);
    if (!user) return 0;
    Object.assign(user, {
      fullName: input.fullName,
      email: input.email,
      departmentId: input.departmentId,
      roleId: input.roleId,
      isActive: input.isActive,
      ...(input.passwordHash ? { passwordHash: input.passwordHash } : {}),
      updatedBy: actor,
      updatedAt: new Date(),
    });
    refreshMemoryCounts();
    return 1;
  }
  return execute(
    SQL.update,
    {
      id: p.int(id),
      fullName: p.text(input.fullName, 150),
      email: p.text(input.email, 256),
      departmentId: p.int(input.departmentId),
      roleId: p.int(input.roleId),
      isActive: p.bit(input.isActive),
      passwordHash: p.text(input.passwordHash, 100),
      actor: p.text(actor, 100),
    },
    tx,
  );
};

const softDeleteUser = async (id, actor, tx) => {
  if (!env.DB_ENABLED) {
    const user = memoryStore.users.find((item) => item.id === id && !item.isDeleted);
    if (!user) return 0;
    Object.assign(user, { isDeleted: true, isActive: false, updatedBy: actor, updatedAt: new Date() });
    refreshMemoryCounts();
    return 1;
  }
  return execute(SQL.softDelete, { id: p.int(id), actor: p.text(actor, 100) }, tx);
};

module.exports = {
  listUsers,
  countUsers,
  findUserById,
  insertUser,
  updateUser,
  softDeleteUser,
};
