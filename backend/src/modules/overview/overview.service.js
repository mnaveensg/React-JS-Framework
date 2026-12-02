'use strict';

const { CACHE_TTL_SECONDS } = require('../../config/constants');
const { cacheGetJson, cacheKeys, cacheSetJson } = require('../../cache/redis');
const { env } = require('../../config/env');
const { query } = require('../../db/database');
const { memoryStore } = require('../../db/memoryStore');

const SQL = {
  summary: `
    SELECT
      (SELECT COUNT(*) FROM dbo.Users WHERE IsDeleted = 0) AS users,
      (SELECT COUNT(*) FROM dbo.Users WHERE IsDeleted = 0 AND IsActive = 1) AS activeUsers,
      (SELECT COUNT(*) FROM dbo.Roles WHERE IsDeleted = 0) AS roles,
      (SELECT COUNT(*) FROM dbo.Departments WHERE IsDeleted = 0) AS departments,
      (SELECT COUNT(*) FROM dbo.RoleDepartments) AS mappings`,
};

/** Counts are cached briefly: they are display-only and counting large tables on every dashboard visit does not scale. */
const getOverviewSummary = async () => {
  if (!env.DB_ENABLED) {
    return {
      users: memoryStore.users.filter((user) => !user.isDeleted).length,
      activeUsers: memoryStore.users.filter((user) => !user.isDeleted && user.isActive).length,
      roles: memoryStore.roles.filter((role) => !role.isDeleted).length,
      departments: memoryStore.departments.filter((department) => !department.isDeleted).length,
      mappings: memoryStore.roleDepartments.length,
    };
  }

  const key = cacheKeys.overviewSummary();
  const cached = await cacheGetJson(key);
  if (cached) return cached;

  const rows = await query(SQL.summary);
  const summary = rows[0] ?? { users: 0, activeUsers: 0, roles: 0, departments: 0, mappings: 0 };
  await cacheSetJson(key, summary, CACHE_TTL_SECONDS.overviewSummary);
  return summary;
};

module.exports = {
  getOverviewSummary,
};
