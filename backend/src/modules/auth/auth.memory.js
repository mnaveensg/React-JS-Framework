'use strict';

const { env } = require('../../config/env');
const { SCREEN_KEYS } = require('../../config/constants');

const DEMO_PASSWORD = env.SEED_ADMIN_PASSWORD ?? 'Admin@12345';
const DEMO_USERNAME = env.SEED_ADMIN_USERNAME ?? 'admin';

const demoUser = {
  id: 1,
  username: DEMO_USERNAME,
  fullName: 'System Administrator',
  email: env.SEED_ADMIN_EMAIL ?? 'admin@example.com',
  roleId: 1,
  roleName: 'Admin',
  departmentId: 1,
  departmentName: 'IT',
  isActive: true,
  roleIsActive: true,
  passwordHash: '',
};

const refreshTokens = new Map();
const revokedSessions = new Set();

const getDemoUserForLogin = (username) => (username === DEMO_USERNAME ? demoUser : null);

const verifyDemoPassword = (password) => password === DEMO_PASSWORD;

const getDemoProfile = () => {
  const screenEntries = [
    [SCREEN_KEYS.dashboard, 'nav.dashboard', '/app/dashboard', 'main', 10],
    [SCREEN_KEYS.overview, 'nav.overview', '/app/overview', 'admin', 20],
    [SCREEN_KEYS.users, 'nav.users', '/app/users', 'admin', 30],
    [SCREEN_KEYS.roles, 'nav.roles', '/app/roles', 'admin', 40],
    [SCREEN_KEYS.departments, 'nav.departments', '/app/departments', 'admin', 50],
    [SCREEN_KEYS.roleDepartments, 'nav.roleDepartments', '/app/role-departments', 'admin', 60],
    [SCREEN_KEYS.screenAccess, 'nav.screenAccess', '/app/screen-access', 'admin', 70],
    [SCREEN_KEYS.auditLogs, 'nav.auditLogs', '/app/audit-logs', 'admin', 80],
  ];

  const permissions = Object.fromEntries(screenEntries.map(([screenKey]) => [screenKey, { read: true, write: true }]));

  return {
    user: {
      id: demoUser.id,
      username: demoUser.username,
      fullName: demoUser.fullName,
      email: demoUser.email,
      roleId: demoUser.roleId,
      roleName: demoUser.roleName,
      departmentId: demoUser.departmentId,
      departmentName: demoUser.departmentName,
    },
    permissions,
    menu: screenEntries.map(([screenKey, nameKey, route, menuGroup, sortOrder]) => ({
      screenKey,
      nameKey,
      route,
      menuGroup,
      sortOrder,
    })),
  };
};

const insertMemoryRefreshToken = (token) => {
  refreshTokens.set(token.tokenId, {
    tokenId: token.tokenId,
    familyId: token.familyId,
    userId: token.userId,
    tokenHash: token.tokenHash,
    expiresAt: token.expiresAt,
    familyCreatedAt: token.familyCreatedAt,
    revokedAt: null,
    revokedReason: null,
    replacedBy: null,
  });
};

const findMemoryRefreshToken = (tokenId) => refreshTokens.get(tokenId) ?? null;

const rotateMemoryRefreshToken = (tokenId, replacedBy, reason) => {
  const token = refreshTokens.get(tokenId);
  if (!token || token.revokedAt) return 0;
  token.revokedAt = new Date();
  token.revokedReason = reason;
  token.replacedBy = replacedBy;
  return 1;
};

const revokeMemoryFamily = (familyId, reason) => {
  let count = 0;
  for (const token of refreshTokens.values()) {
    if (token.familyId === familyId && !token.revokedAt) {
      token.revokedAt = new Date();
      token.revokedReason = reason;
      count += 1;
    }
  }
  return count;
};

module.exports = {
  demoUser,
  revokedSessions,
  getDemoUserForLogin,
  verifyDemoPassword,
  getDemoProfile,
  insertMemoryRefreshToken,
  findMemoryRefreshToken,
  rotateMemoryRefreshToken,
  revokeMemoryFamily,
};
