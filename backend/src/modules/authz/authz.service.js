'use strict';

const { ACCESS_LEVELS, CACHE_TTL_SECONDS } = require('../../config/constants');
const { cacheDelete, cacheGetJson, cacheKeys, cacheSetJson } = require('../../cache/redis');
const { findAuthUser, findRoleIsActive, findRoleScreens } = require('./authz.repository');
const { env } = require('../../config/env');
const { getDemoProfile } = require('../auth/auth.memory');

const getAuthUser = async (userId) => {
  if (!env.DB_ENABLED) {
    const profile = getDemoProfile();
    if (profile.user.id !== userId) return null;
    return { ...profile.user, isActive: true };
  }

  const key = cacheKeys.authUser(userId);
  const cached = await cacheGetJson(key);
  if (cached) return cached;

  const user = await findAuthUser(userId);
  if (user) {
    await cacheSetJson(key, user, CACHE_TTL_SECONDS.authUser);
  }
  return user;
};

const getRoleAccess = async (roleId) => {
  if (!env.DB_ENABLED) {
    const profile = getDemoProfile();
    if (roleId !== profile.user.roleId) {
      return { isActive: false, screens: [], permissions: {} };
    }
    const screens = profile.menu.map((item) => ({
      screenKey: item.screenKey,
      nameKey: item.nameKey,
      route: item.route,
      menuGroup: item.menuGroup,
      sortOrder: item.sortOrder,
      canRead: true,
      canWrite: true,
    }));
    return { isActive: true, screens, permissions: profile.permissions };
  }

  const key = cacheKeys.roleAccess(roleId);
  const cached = await cacheGetJson(key);
  if (cached) return cached;

  const isActive = await findRoleIsActive(roleId);
  const screens = isActive ? await findRoleScreens(roleId) : [];
  const permissions = {};
  for (const screen of screens) {
    permissions[screen.screenKey] = { read: screen.canRead, write: screen.canWrite };
  }
  const access = { isActive, screens, permissions };
  await cacheSetJson(key, access, CACHE_TTL_SECONDS.roleAccess);
  return access;
};

const hasAccess = (permissions, screenKey, level) => {
  const grant = permissions[screenKey];
  if (!grant) return false;
  return level === ACCESS_LEVELS.write ? grant.write : grant.read;
};

/** Call after any change to a user's role, department, active flag or deletion. */
const invalidateUserCache = (userId) => cacheDelete(cacheKeys.authUser(userId));

/** Call after any change to a role's screen access or active flag. */
const invalidateRoleCache = (roleId) => cacheDelete(cacheKeys.roleAccess(roleId));

module.exports = {
  getAuthUser,
  getRoleAccess,
  hasAccess,
  invalidateUserCache,
  invalidateRoleCache,
};
