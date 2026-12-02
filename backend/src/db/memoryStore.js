'use strict';

const { SCREEN_KEYS } = require('../config/constants');
const { env } = require('../config/env');

const seededAt = new Date('2026-01-15T08:00:00.000Z');
const AUDIT_ID_START = 1_000_000n;
const NOTIFICATION_ID_START = 2_000_000n;
const seededAdminUsername = env.SEED_ADMIN_USERNAME ?? 'admin';

const audited = { createdBy: 'system', createdAt: seededAt, updatedBy: null, updatedAt: null, isDeleted: false };

const state = {
  nextIds: { user: 3, role: 3, department: 3, roleDepartment: 7, audit: AUDIT_ID_START, notification: NOTIFICATION_ID_START },
  roles: [
    {
      id: 1,
      name: 'Admin',
      description: 'Full system access',
      isActive: true,
      isSystem: true,
      userCount: 1,
      departmentCount: 3,
      ...audited,
    },
    {
      id: 2,
      name: 'Manager',
      description: 'Manage assigned departments',
      isActive: true,
      isSystem: false,
      userCount: 1,
      departmentCount: 2,
      ...audited,
    },
    {
      id: 3,
      name: 'Employee',
      description: 'Standard application access',
      isActive: true,
      isSystem: false,
      userCount: 1,
      departmentCount: 2,
      ...audited,
    },
  ],
  departments: [
    { id: 1, name: 'IT', description: 'Information Technology', isActive: true, userCount: 1, roleCount: 3, ...audited },
    { id: 2, name: 'Operations', description: 'Business Operations', isActive: true, userCount: 1, roleCount: 2, ...audited },
    { id: 3, name: 'Human Resources', description: 'People and Culture', isActive: true, userCount: 1, roleCount: 2, ...audited },
  ],
  roleDepartments: [
    { id: 1, roleId: 1, departmentId: 1, createdBy: 'system', createdAt: seededAt },
    { id: 2, roleId: 1, departmentId: 2, createdBy: 'system', createdAt: seededAt },
    { id: 3, roleId: 1, departmentId: 3, createdBy: 'system', createdAt: seededAt },
    { id: 4, roleId: 2, departmentId: 2, createdBy: 'system', createdAt: seededAt },
    { id: 5, roleId: 2, departmentId: 3, createdBy: 'system', createdAt: seededAt },
    { id: 6, roleId: 3, departmentId: 1, createdBy: 'system', createdAt: seededAt },
    { id: 7, roleId: 3, departmentId: 2, createdBy: 'system', createdAt: seededAt },
  ],
  users: [
    {
      id: 1,
      username: seededAdminUsername,
      passwordHash: '',
      fullName: 'System Administrator',
      email: env.SEED_ADMIN_EMAIL ?? 'admin@example.com',
      departmentId: 1,
      roleId: 1,
      isActive: true,
      lastLoginAt: seededAt,
      ...audited,
    },
    {
      id: 2,
      username: 'jane.manager',
      passwordHash: '',
      fullName: 'Jane Manager',
      email: 'jane.manager@example.com',
      departmentId: 2,
      roleId: 2,
      isActive: true,
      lastLoginAt: null,
      ...audited,
    },
    {
      id: 3,
      username: 'sam.employee',
      passwordHash: '',
      fullName: 'Sam Employee',
      email: 'sam.employee@example.com',
      departmentId: 3,
      roleId: 3,
      isActive: true,
      lastLoginAt: null,
      ...audited,
    },
  ],
  screens: Object.values(SCREEN_KEYS).map((screenKey, index) => ({
    id: index + 1,
    screenKey,
    nameKey: `nav.${screenKey}`,
    menuGroup: index === 0 ? 'main' : 'admin',
    sortOrder: (index + 1) * 10,
  })),
  screenAccess: new Map(),
  auditLogs: [
    {
      id: '1000000',
      entityType: 'SESSION',
      entityId: 'demo',
      action: 'LOGIN',
      oldValues: null,
      newValues: null,
      performedBy: seededAdminUsername,
      performedAt: seededAt,
      ipAddress: '127.0.0.1',
      requestId: 'seed',
    },
  ],
  notifications: [
    {
      id: '2000000',
      userId: 1,
      type: 'info',
      titleKey: 'notifications.welcome.title',
      messageKey: 'notifications.welcome.message',
      params: JSON.stringify({ by: 'system' }),
      isRead: false,
      createdAt: seededAt,
    },
  ],
};

for (const role of state.roles) {
  state.screenAccess.set(
    role.id,
    state.screens.map((screen) => ({ screenId: screen.id, canRead: true, canWrite: role.id === 1 })),
  );
}

const memoryStore = state;

function nextMemoryId(key) {
  if (key === 'audit' || key === 'notification') {
    const id = state.nextIds[key] + 1n;
    state.nextIds[key] = id;
    return id.toString();
  }
  const id = state.nextIds[key] + 1;
  state.nextIds[key] = id;
  return id;
}

const memoryNameMatches = (value, search) => !search || value.toLowerCase().startsWith(search.toLowerCase());

/** Keyset page of `limit + 1` rows, mirroring what the SQL repositories return. */
const memoryPage = (rows, filters) =>
  rows.filter((row) => !filters.cursor || Number(row.id) < Number(filters.cursor)).slice(0, filters.limit + 1);

/** API shape of a user: never includes the password hash or store bookkeeping. */
const getMemoryUserView = (user) => {
  const fields = { ...user };
  delete fields.passwordHash;
  delete fields.isDeleted;
  const role = state.roles.find((item) => item.id === user.roleId && !item.isDeleted);
  const department = state.departments.find((item) => item.id === user.departmentId && !item.isDeleted);
  return {
    ...fields,
    roleName: role?.name ?? '',
    departmentName: department?.name ?? '',
    mfaEnrolled: false,
  };
};

const refreshMemoryCounts = () => {
  for (const role of state.roles) {
    role.userCount = state.users.filter((user) => !user.isDeleted && user.roleId === role.id).length;
    role.departmentCount = state.roleDepartments.filter((mapping) => mapping.roleId === role.id).length;
  }
  for (const department of state.departments) {
    department.userCount = state.users.filter((user) => !user.isDeleted && user.departmentId === department.id).length;
    department.roleCount = state.roleDepartments.filter((mapping) => mapping.departmentId === department.id).length;
  }
};

const getMemoryRoleDepartmentView = (mapping) => ({
  ...mapping,
  roleName: state.roles.find((role) => role.id === mapping.roleId)?.name ?? '',
  departmentName: state.departments.find((department) => department.id === mapping.departmentId)?.name ?? '',
  userCount: state.users.filter((user) => !user.isDeleted && user.roleId === mapping.roleId && user.departmentId === mapping.departmentId)
    .length,
});

module.exports = {
  memoryStore,
  nextMemoryId,
  memoryNameMatches,
  memoryPage,
  getMemoryUserView,
  refreshMemoryCounts,
  getMemoryRoleDepartmentView,
};
