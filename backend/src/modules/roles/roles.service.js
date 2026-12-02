'use strict';

const { AUDIT_ACTIONS, ENTITY_TYPES } = require('../../config/constants');
const { onCommit, withTransaction } = require('../../db/database');
const { toDuplicateError } = require('../../db/errors');
const { toPage } = require('../../db/pagination');
const { logger } = require('../../logging/logger');
const { getActor } = require('../../logging/requestContext');
const { AppError, ERROR_CODES } = require('../../utils/AppError');
const { recordAudit } = require('../audit/audit.repository');
const { invalidateRoleCache } = require('../authz/authz.service');
const {
  countRoles,
  deleteRoleAccess,
  deleteRoleMappings,
  findRoleById,
  insertRole,
  listRoles,
  softDeleteRole,
  updateRole,
} = require('./roles.repository');

const DUPLICATE_MESSAGE = 'A role with this name already exists';

const auditView = (role) => ({ name: role.name, description: role.description, isActive: role.isActive });

const getRolePage = async (filters) => {
  const [rows, total] = await Promise.all([listRoles(filters), filters.cursor ? undefined : countRoles(filters)]);
  return toPage(rows, filters.limit, total);
};

const createRole = async (input) => {
  const actor = getActor().username;
  try {
    return await withTransaction(async (tx) => {
      const id = await insertRole(input, actor, tx);
      const created = await findRoleById(id, tx);
      if (!created) throw new Error(`Role ${id} missing right after insert`);
      await recordAudit({ entityType: ENTITY_TYPES.role, entityId: id, action: AUDIT_ACTIONS.create, newValues: auditView(created) }, tx);
      logger.info('role.created', { roleId: id, name: created.name });
      return created;
    });
  } catch (error) {
    throw toDuplicateError(error, DUPLICATE_MESSAGE);
  }
};

const editRole = async (id, input) => {
  const actor = getActor().username;
  try {
    return await withTransaction(async (tx) => {
      const before = await findRoleById(id, tx);
      if (!before) throw AppError.notFound('Role not found');
      if (before.isSystem && (!input.isActive || input.name !== before.name)) {
        throw AppError.forbidden('System roles cannot be renamed or deactivated', ERROR_CODES.protectedResource);
      }

      await updateRole(id, input, actor, tx);
      const after = await findRoleById(id, tx);
      if (!after) throw new Error(`Role ${id} missing right after update`);
      await recordAudit(
        {
          entityType: ENTITY_TYPES.role,
          entityId: id,
          action: AUDIT_ACTIONS.update,
          oldValues: auditView(before),
          newValues: auditView(after),
        },
        tx,
      );
      onCommit(tx, () => invalidateRoleCache(id)); // isActive is part of the cached role access
      logger.info('role.updated', { roleId: id });
      return after;
    });
  } catch (error) {
    throw toDuplicateError(error, DUPLICATE_MESSAGE);
  }
};

const removeRole = async (id) => {
  const actor = getActor().username;
  await withTransaction(async (tx) => {
    const existing = await findRoleById(id, tx);
    if (!existing) throw AppError.notFound('Role not found');
    if (existing.isSystem) {
      throw AppError.forbidden('System roles cannot be deleted', ERROR_CODES.protectedResource);
    }
    if (existing.userCount > 0) {
      throw AppError.conflict(`Role is assigned to ${existing.userCount} user(s); reassign them first`, ERROR_CODES.inUse);
    }

    await deleteRoleMappings(id, tx);
    await deleteRoleAccess(id, tx);
    await softDeleteRole(id, actor, tx);
    await recordAudit({ entityType: ENTITY_TYPES.role, entityId: id, action: AUDIT_ACTIONS.delete, oldValues: auditView(existing) }, tx);
    onCommit(tx, () => invalidateRoleCache(id));
    logger.info('role.deleted', { roleId: id });
  });
};

module.exports = {
  getRolePage,
  createRole,
  editRole,
  removeRole,
};
