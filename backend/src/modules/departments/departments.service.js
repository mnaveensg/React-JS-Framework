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
  countDepartments,
  deleteDepartmentMappings,
  findDepartmentById,
  insertDepartment,
  listDepartments,
  softDeleteDepartment,
  updateDepartment,
} = require('./departments.repository');

const DUPLICATE_MESSAGE = 'A department with this name already exists';

const auditView = (department) => ({
  name: department.name,
  description: department.description,
  isActive: department.isActive,
});

const getDepartmentPage = async (filters) => {
  // The total is only computed for the first page; deeper pages reuse it on the client.
  const [rows, total] = await Promise.all([listDepartments(filters), filters.cursor ? undefined : countDepartments(filters)]);
  return toPage(rows, filters.limit, total);
};

const createDepartment = async (input) => {
  const actor = getActor().username;
  try {
    return await withTransaction(async (tx) => {
      const id = await insertDepartment(input, actor, tx);
      const created = await findDepartmentById(id, tx);
      if (!created) throw new Error(`Department ${id} missing right after insert`);
      await recordAudit(
        { entityType: ENTITY_TYPES.department, entityId: id, action: AUDIT_ACTIONS.create, newValues: auditView(created) },
        tx,
      );
      logger.info('department.created', { departmentId: id, name: created.name });
      return created;
    });
  } catch (error) {
    throw toDuplicateError(error, DUPLICATE_MESSAGE);
  }
};

const editDepartment = async (id, input) => {
  const actor = getActor().username;
  try {
    return await withTransaction(async (tx) => {
      const before = await findDepartmentById(id, tx);
      if (!before) throw AppError.notFound('Department not found');

      await updateDepartment(id, input, actor, tx);
      const after = await findDepartmentById(id, tx);
      if (!after) throw new Error(`Department ${id} missing right after update`);
      await recordAudit(
        {
          entityType: ENTITY_TYPES.department,
          entityId: id,
          action: AUDIT_ACTIONS.update,
          oldValues: auditView(before),
          newValues: auditView(after),
        },
        tx,
      );
      logger.info('department.updated', { departmentId: id });
      return after;
    });
  } catch (error) {
    throw toDuplicateError(error, DUPLICATE_MESSAGE);
  }
};

const removeDepartment = async (id) => {
  const actor = getActor().username;
  await withTransaction(async (tx) => {
    const existing = await findDepartmentById(id, tx);
    if (!existing) throw AppError.notFound('Department not found');
    if (existing.userCount > 0) {
      throw AppError.conflict(`Department has ${existing.userCount} user(s); reassign them first`, ERROR_CODES.inUse);
    }

    await deleteDepartmentMappings(id, tx);
    await softDeleteDepartment(id, actor, tx);
    await recordAudit(
      { entityType: ENTITY_TYPES.department, entityId: id, action: AUDIT_ACTIONS.delete, oldValues: auditView(existing) },
      tx,
    );
    logger.info('department.deleted', { departmentId: id });
  });
};

module.exports = {
  getDepartmentPage,
  createDepartment,
  editDepartment,
  removeDepartment,
};
