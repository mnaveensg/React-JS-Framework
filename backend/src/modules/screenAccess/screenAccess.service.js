'use strict';

const { AUDIT_ACTIONS, ENTITY_TYPES, NOTIFICATION_TYPES } = require('../../config/constants');
const { onCommit, withTransaction } = require('../../db/database');
const { logger } = require('../../logging/logger');
const { getActor } = require('../../logging/requestContext');
const { AppError, ERROR_CODES } = require('../../utils/AppError');
const { recordAudit } = require('../audit/audit.repository');
const { invalidateRoleCache } = require('../authz/authz.service');
const { notifyRole } = require('../notifications/notifications.repository');
const { findAccessRole, listScreenAccess, replaceScreenAccess } = require('./screenAccess.repository');

const auditView = (screens) =>
  Object.fromEntries(
    screens.filter((screen) => screen.canRead).map((screen) => [screen.screenKey, { read: screen.canRead, write: screen.canWrite }]),
  );

const getScreenAccess = async (roleId) => {
  const role = await findAccessRole(roleId);
  if (!role) throw AppError.notFound('Role not found');
  return { role, screens: await listScreenAccess(roleId) };
};

const saveScreenAccess = async (roleId, input) => {
  const actor = getActor().username;

  return withTransaction(async (tx) => {
    const role = await findAccessRole(roleId, tx);
    if (!role) throw AppError.notFound('Role not found');
    // Guards against locking everyone out of the admin screens.
    if (role.isSystem) {
      throw AppError.forbidden('Access of a system role cannot be changed', ERROR_CODES.protectedResource);
    }

    const before = await listScreenAccess(roleId, tx);
    await replaceScreenAccess(roleId, input.permissions, actor, tx);
    const after = await listScreenAccess(roleId, tx);

    await recordAudit(
      {
        entityType: ENTITY_TYPES.screenAccess,
        entityId: roleId,
        action: AUDIT_ACTIONS.update,
        oldValues: { role: role.name, access: auditView(before) },
        newValues: { role: role.name, access: auditView(after) },
      },
      tx,
    );
    await notifyRole(
      roleId,
      {
        type: NOTIFICATION_TYPES.warning,
        titleKey: 'notifications.accessChanged.title',
        messageKey: 'notifications.accessChanged.message',
        params: { by: actor },
      },
      tx,
    );
    onCommit(tx, () => invalidateRoleCache(roleId));
    logger.info('screen_access.updated', { roleId, grantedScreens: after.filter((screen) => screen.canRead).length });
    return { role, screens: after };
  });
};

module.exports = {
  getScreenAccess,
  saveScreenAccess,
};
