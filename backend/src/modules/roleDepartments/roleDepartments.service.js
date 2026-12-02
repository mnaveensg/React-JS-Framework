'use strict';

const { AUDIT_ACTIONS, ENTITY_TYPES } = require('../../config/constants');
const { withTransaction } = require('../../db/database');
const { toDuplicateError } = require('../../db/errors');
const { toPage } = require('../../db/pagination');
const { logger } = require('../../logging/logger');
const { getActor } = require('../../logging/requestContext');
const { AppError, ERROR_CODES } = require('../../utils/AppError');
const { recordAudit } = require('../audit/audit.repository');
const {
  countRoleDepartments,
  deleteRoleDepartment,
  findRoleDepartmentById,
  insertRoleDepartment,
  listRoleDepartments,
} = require('./roleDepartments.repository');

const auditView = (row) => ({
  roleId: row.roleId,
  roleName: row.roleName,
  departmentId: row.departmentId,
  departmentName: row.departmentName,
});

const getRoleDepartmentPage = async (filters) => {
  const [rows, total] = await Promise.all([listRoleDepartments(filters), filters.cursor ? undefined : countRoleDepartments(filters)]);
  return toPage(rows, filters.limit, total);
};

const createRoleDepartment = async (input) => {
  const actor = getActor().username;
  try {
    return await withTransaction(async (tx) => {
      const id = await insertRoleDepartment(input, actor, tx);
      if (id === null) throw AppError.notFound('Role or department not found');

      const created = await findRoleDepartmentById(id, tx);
      if (!created) throw new Error(`Role-department ${id} missing right after insert`);
      await recordAudit(
        { entityType: ENTITY_TYPES.roleDepartment, entityId: id, action: AUDIT_ACTIONS.create, newValues: auditView(created) },
        tx,
      );
      logger.info('role_department.created', { roleDepartmentId: id, roleId: input.roleId, departmentId: input.departmentId });
      return created;
    });
  } catch (error) {
    throw toDuplicateError(error, 'This role is already mapped to the department');
  }
};

const removeRoleDepartment = async (id) => {
  await withTransaction(async (tx) => {
    const existing = await findRoleDepartmentById(id, tx);
    if (!existing) throw AppError.notFound('Mapping not found');
    if (existing.userCount > 0) {
      throw AppError.conflict(`${existing.userCount} user(s) hold this role in this department`, ERROR_CODES.inUse);
    }

    await deleteRoleDepartment(id, tx);
    await recordAudit(
      { entityType: ENTITY_TYPES.roleDepartment, entityId: id, action: AUDIT_ACTIONS.delete, oldValues: auditView(existing) },
      tx,
    );
    logger.info('role_department.deleted', { roleDepartmentId: id });
  });
};

module.exports = {
  getRoleDepartmentPage,
  createRoleDepartment,
  removeRoleDepartment,
};
