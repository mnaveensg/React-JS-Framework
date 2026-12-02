'use strict';

const { MAX_OPTIONS } = require('../../config/constants');
const { env } = require('../../config/env');
const { execute, p, query } = require('../../db/database');
const { memoryDuplicateError } = require('../../db/errors');
const { memoryNameMatches, memoryPage, memoryStore, nextMemoryId, refreshMemoryCounts } = require('../../db/memoryStore');

const { toPrefixPattern } = require('../../utils/text');

const SELECT_COLUMNS = `
  d.DepartmentId AS id, d.DepartmentName AS name, d.Description AS description, d.IsActive AS isActive,
  (SELECT COUNT(*) FROM dbo.Users u WHERE u.DepartmentId = d.DepartmentId AND u.IsDeleted = 0) AS userCount,
  (SELECT COUNT(*) FROM dbo.RoleDepartments rd WHERE rd.DepartmentId = d.DepartmentId) AS roleCount,
  d.CreatedBy AS createdBy, d.CreatedAt AS createdAt, d.UpdatedBy AS updatedBy, d.UpdatedAt AS updatedAt`;

const LIST_FILTER = `
  d.IsDeleted = 0
  AND (@search IS NULL OR d.DepartmentName LIKE @search ESCAPE '\\')`;

const SQL = {
  list: `
    SELECT TOP (@limit) ${SELECT_COLUMNS}
    FROM dbo.Departments d
    WHERE ${LIST_FILTER} AND (@cursor IS NULL OR d.DepartmentId < @cursor)
    ORDER BY d.DepartmentId DESC
    OPTION (RECOMPILE)`,

  count: `SELECT COUNT(*) AS total FROM dbo.Departments d WHERE ${LIST_FILTER} OPTION (RECOMPILE)`,

  findById: `SELECT ${SELECT_COLUMNS} FROM dbo.Departments d WHERE d.DepartmentId = @id AND d.IsDeleted = 0`,

  options: `
    SELECT TOP (${MAX_OPTIONS}) DepartmentId AS id, DepartmentName AS name
    FROM dbo.Departments
    WHERE IsDeleted = 0 AND IsActive = 1
    ORDER BY DepartmentName`,

  insert: `
    INSERT INTO dbo.Departments (DepartmentName, Description, IsActive, CreatedBy)
    OUTPUT inserted.DepartmentId AS id
    VALUES (@name, @description, @isActive, @actor)`,

  update: `
    UPDATE dbo.Departments
    SET DepartmentName = @name, Description = @description, IsActive = @isActive,
        UpdatedBy = @actor, UpdatedAt = SYSUTCDATETIME()
    WHERE DepartmentId = @id AND IsDeleted = 0`,

  softDelete: `
    UPDATE dbo.Departments
    SET IsDeleted = 1, IsActive = 0, DeletedBy = @actor, DeletedAt = SYSUTCDATETIME()
    WHERE DepartmentId = @id AND IsDeleted = 0`,

  deleteMappings: `DELETE FROM dbo.RoleDepartments WHERE DepartmentId = @id`,
};

const searchParam = (filters) => p.text(filters.search ? toPrefixPattern(filters.search) : null, 102);

const memoryMatchingDepartments = (filters) =>
  memoryStore.departments.filter((item) => !item.isDeleted && memoryNameMatches(item.name, filters.search));

const listDepartments = (filters) => {
  if (!env.DB_ENABLED)
    return Promise.resolve(
      memoryPage(
        memoryMatchingDepartments(filters).sort((a, b) => b.id - a.id),
        filters,
      ),
    );
  return query(SQL.list, {
    cursor: p.int(filters.cursor ?? null),
    limit: p.int(filters.limit + 1),
    search: searchParam(filters),
  });
};

const countDepartments = async (filters) => {
  if (!env.DB_ENABLED) return memoryMatchingDepartments(filters).length;
  const rows = await query(SQL.count, { search: searchParam(filters) });
  return rows[0]?.total ?? 0;
};

const findDepartmentById = async (id, tx) => {
  if (!env.DB_ENABLED) {
    const department = memoryStore.departments.find((item) => item.id === id && !item.isDeleted);
    return department ? { ...department } : null;
  }
  const rows = await query(SQL.findById, { id: p.int(id) }, tx);
  return rows[0] ?? null;
};

const listDepartmentOptions = () => {
  if (!env.DB_ENABLED) {
    const options = memoryStore.departments
      .filter((item) => item.isActive && !item.isDeleted)
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, MAX_OPTIONS)
      .map(({ id, name }) => ({ id, name }));
    return Promise.resolve(options);
  }
  return query(SQL.options);
};

const insertDepartment = async (input, actor, tx) => {
  if (!env.DB_ENABLED) {
    if (memoryStore.departments.some((item) => !item.isDeleted && item.name.toLowerCase() === input.name.toLowerCase()))
      throw memoryDuplicateError('Duplicate department');
    const id = nextMemoryId('department');
    memoryStore.departments.push({
      id,
      ...input,
      userCount: 0,
      roleCount: 0,
      createdBy: actor,
      createdAt: new Date(),
      updatedBy: null,
      updatedAt: null,
      isDeleted: false,
    });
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

const updateDepartment = async (id, input, actor, tx) => {
  if (!env.DB_ENABLED) {
    const department = memoryStore.departments.find((item) => item.id === id && !item.isDeleted);
    if (!department) return 0;
    if (memoryStore.departments.some((item) => item.id !== id && !item.isDeleted && item.name.toLowerCase() === input.name.toLowerCase()))
      throw memoryDuplicateError('Duplicate department');
    Object.assign(department, { ...input, updatedBy: actor, updatedAt: new Date() });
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

const softDeleteDepartment = async (id, actor, tx) => {
  if (!env.DB_ENABLED) {
    const department = memoryStore.departments.find((item) => item.id === id && !item.isDeleted);
    if (!department) return 0;
    Object.assign(department, { isDeleted: true, isActive: false, updatedBy: actor, updatedAt: new Date() });
    return 1;
  }
  return execute(SQL.softDelete, { id: p.int(id), actor: p.text(actor, 100) }, tx);
};

const deleteDepartmentMappings = async (id, tx) => {
  if (!env.DB_ENABLED) {
    memoryStore.roleDepartments = memoryStore.roleDepartments.filter((mapping) => mapping.departmentId !== id);
    refreshMemoryCounts();
    return 1;
  }
  return execute(SQL.deleteMappings, { id: p.int(id) }, tx);
};

module.exports = {
  listDepartments,
  countDepartments,
  findDepartmentById,
  listDepartmentOptions,
  insertDepartment,
  updateDepartment,
  softDeleteDepartment,
  deleteDepartmentMappings,
};
