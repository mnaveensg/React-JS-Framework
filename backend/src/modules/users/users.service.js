'use strict';

const { AUDIT_ACTIONS, ENTITY_TYPES, NOTIFICATION_TYPES, REFRESH_REVOKE_REASONS } = require('../../config/constants');
const { onCommit, withTransaction } = require('../../db/database');
const { toDuplicateError } = require('../../db/errors');
const { toPage } = require('../../db/pagination');
const { logger } = require('../../logging/logger');
const { getActor } = require('../../logging/requestContext');
const { AppError, ERROR_CODES } = require('../../utils/AppError');
const { hashPassword } = require('../../utils/password');
const { recordAudit } = require('../audit/audit.repository');
const { revokeUserTokens } = require('../auth/auth.repository');
const { deleteMfaEnrolment } = require('../auth/mfa.repository');
const { invalidateUserCache } = require('../authz/authz.service');
const { notifyUser } = require('../notifications/notifications.repository');
const { isRoleMappedToDepartment } = require('../roleDepartments/roleDepartments.repository');
const { countUsers, findUserById, insertUser, listUsers, softDeleteUser, updateUser } = require('./users.repository');

const DUPLICATE_MESSAGE = 'A user with this username already exists';

// Passwords and hashes are never part of an audit payload.
const auditView = (user) => ({
  username: user.username,
  fullName: user.fullName,
  email: user.email,
  departmentId: user.departmentId,
  departmentName: user.departmentName,
  roleId: user.roleId,
  roleName: user.roleName,
  isActive: user.isActive,
});

const assertRoleMappedToDepartment = async (roleId, departmentId, tx) => {
  if (!(await isRoleMappedToDepartment(roleId, departmentId, tx))) {
    throw AppError.badRequest('The selected role is not mapped to the selected department', ERROR_CODES.roleNotMapped);
  }
};

const getUserPage = async (filters) => {
  const [rows, total] = await Promise.all([listUsers(filters), filters.cursor ? undefined : countUsers(filters)]);
  return toPage(rows, filters.limit, total);
};

const createUser = async (input) => {
  const actor = getActor().username;
  const passwordHash = await hashPassword(input.password); // CPU-bound: keep it outside the transaction
  try {
    return await withTransaction(async (tx) => {
      await assertRoleMappedToDepartment(input.roleId, input.departmentId, tx);

      const id = await insertUser({ ...input, passwordHash }, actor, tx);
      const created = await findUserById(id, tx);
      if (!created) throw new Error(`User ${id} missing right after insert`);

      await recordAudit({ entityType: ENTITY_TYPES.user, entityId: id, action: AUDIT_ACTIONS.create, newValues: auditView(created) }, tx);
      await notifyUser(
        id,
        {
          type: NOTIFICATION_TYPES.success,
          titleKey: 'notifications.welcome.title',
          messageKey: 'notifications.welcome.message',
          params: { by: actor },
        },
        tx,
      );
      logger.info('user.created', { userId: id, username: created.username });
      return created;
    });
  } catch (error) {
    throw toDuplicateError(error, DUPLICATE_MESSAGE);
  }
};

const editUser = async (id, input) => {
  const actor = getActor();
  const passwordHash = input.password ? await hashPassword(input.password) : null;

  return withTransaction(async (tx) => {
    const before = await findUserById(id, tx);
    if (!before) throw AppError.notFound('User not found');
    if (actor.userId === id && !input.isActive) {
      throw AppError.forbidden('You cannot deactivate your own account', ERROR_CODES.protectedResource);
    }
    if (before.roleId !== input.roleId || before.departmentId !== input.departmentId) {
      await assertRoleMappedToDepartment(input.roleId, input.departmentId, tx);
    }

    await updateUser(id, { ...input, passwordHash }, actor.username, tx);
    const after = await findUserById(id, tx);
    if (!after) throw new Error(`User ${id} missing right after update`);

    await recordAudit(
      {
        entityType: ENTITY_TYPES.user,
        entityId: id,
        action: AUDIT_ACTIONS.update,
        oldValues: auditView(before),
        newValues: { ...auditView(after), passwordChanged: passwordHash !== null },
      },
      tx,
    );

    // Existing sessions must not outlive a disable or a password change.
    if (!input.isActive) {
      await revokeUserTokens(id, REFRESH_REVOKE_REASONS.userDisabled, tx);
    } else if (passwordHash) {
      await revokeUserTokens(id, REFRESH_REVOKE_REASONS.passwordChanged, tx);
    }
    if (actor.userId !== id) {
      await notifyUser(
        id,
        {
          type: NOTIFICATION_TYPES.info,
          titleKey: 'notifications.userUpdated.title',
          messageKey: 'notifications.userUpdated.message',
          params: { by: actor.username },
        },
        tx,
      );
    }
    onCommit(tx, () => invalidateUserCache(id));
    logger.info('user.updated', { userId: id, passwordChanged: passwordHash !== null });
    return after;
  });
};

const removeUser = async (id) => {
  const actor = getActor();
  if (actor.userId === id) {
    throw AppError.forbidden('You cannot delete your own account', ERROR_CODES.protectedResource);
  }

  await withTransaction(async (tx) => {
    const existing = await findUserById(id, tx);
    if (!existing) throw AppError.notFound('User not found');

    await softDeleteUser(id, actor.username, tx);
    await revokeUserTokens(id, REFRESH_REVOKE_REASONS.userDisabled, tx);
    await recordAudit({ entityType: ENTITY_TYPES.user, entityId: id, action: AUDIT_ACTIONS.delete, oldValues: auditView(existing) }, tx);
    onCommit(tx, () => invalidateUserCache(id));
    logger.info('user.deleted', { userId: id, username: existing.username });
  });
};

/** Administrator action: the user links a Google account again and gets new recovery codes at the next sign-in. */
const resetUserMfa = async (id) => {
  await withTransaction(async (tx) => {
    const user = await findUserById(id, tx);
    if (!user) throw AppError.notFound('User not found');
    if (!(await deleteMfaEnrolment(id, tx))) {
      throw AppError.conflict('This user has not enrolled in MFA', ERROR_CODES.conflict);
    }

    await revokeUserTokens(id, REFRESH_REVOKE_REASONS.mfaReset, tx);
    await recordAudit(
      {
        entityType: ENTITY_TYPES.user,
        entityId: id,
        action: AUDIT_ACTIONS.update,
        oldValues: { mfaEnrolled: true },
        newValues: { mfaEnrolled: false },
      },
      tx,
    );
    await notifyUser(
      id,
      { type: NOTIFICATION_TYPES.warning, titleKey: 'notifications.mfaReset.title', messageKey: 'notifications.mfaReset.message' },
      tx,
    );
    onCommit(tx, () => invalidateUserCache(id));
    logger.info('user.mfa_reset', { userId: id });
  });
};

module.exports = {
  getUserPage,
  createUser,
  editUser,
  removeUser,
  resetUserMfa,
};
