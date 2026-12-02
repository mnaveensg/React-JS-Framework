'use strict';

const API_PREFIX = '/api/v1';

const REFRESH_COOKIE_NAME = 'refresh_token';
// Cookie is only sent to the auth endpoints, never to business APIs.
const REFRESH_COOKIE_PATH = `${API_PREFIX}/auth`;

const REQUEST_ID_HEADER = 'x-request-id';
const TOKEN_REFRESH_HINT_HEADER = 'x-token-refresh-hint';

const DEFAULT_PAGE_SIZE = 30;
const MAX_PAGE_SIZE = 100;
const MAX_OPTIONS = 500;
const MAX_INT32 = 2_147_483_647;

const SCREEN_KEYS = {
  dashboard: 'dashboard',
  overview: 'overview',
  users: 'users',
  roles: 'roles',
  departments: 'departments',
  roleDepartments: 'role-departments',
  screenAccess: 'screen-access',
  auditLogs: 'audit-logs',
};

const ACCESS_LEVELS = { read: 'read', write: 'write' };

const ENTITY_TYPES = {
  user: 'USER',
  role: 'ROLE',
  department: 'DEPARTMENT',
  roleDepartment: 'ROLE_DEPARTMENT',
  screenAccess: 'SCREEN_ACCESS',
  session: 'SESSION',
};

const AUDIT_ACTIONS = {
  create: 'CREATE',
  update: 'UPDATE',
  delete: 'DELETE',
  login: 'LOGIN',
  logout: 'LOGOUT',
};

const REFRESH_REVOKE_REASONS = {
  rotated: 'ROTATED',
  logout: 'LOGOUT',
  reuseDetected: 'REUSE_DETECTED',
  userDisabled: 'USER_DISABLED',
  passwordChanged: 'PASSWORD_CHANGED',
  sessionExpired: 'SESSION_EXPIRED',
  mfaReset: 'MFA_RESET',
};

const SYSTEM_ACTOR = 'system';

const CACHE_TTL_SECONDS = {
  authUser: 300,
  roleAccess: 300,
  overviewSummary: 60,
};

const NOTIFICATION_TYPES = { info: 'info', success: 'success', warning: 'warning', error: 'error' };

const MFA_RECOVERY_CODE_COUNT = 10;
const MFA_CHALLENGE_TTL_SECONDS = 300;
// 'privileged' enforcement applies to roles that can change who may do what.
const MFA_PRIVILEGED_SCREENS = [SCREEN_KEYS.users, SCREEN_KEYS.roles, SCREEN_KEYS.screenAccess];

const MAINTENANCE_INTERVAL_MS = 6 * 60 * 60 * 1000;
const PURGE_BATCH_SIZE = 5000;

module.exports = {
  API_PREFIX,
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
  REQUEST_ID_HEADER,
  TOKEN_REFRESH_HINT_HEADER,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  MAX_OPTIONS,
  MAX_INT32,
  SCREEN_KEYS,
  ACCESS_LEVELS,
  ENTITY_TYPES,
  AUDIT_ACTIONS,
  REFRESH_REVOKE_REASONS,
  SYSTEM_ACTOR,
  CACHE_TTL_SECONDS,
  NOTIFICATION_TYPES,
  MFA_RECOVERY_CODE_COUNT,
  MFA_CHALLENGE_TTL_SECONDS,
  MFA_PRIVILEGED_SCREENS,
  MAINTENANCE_INTERVAL_MS,
  PURGE_BATCH_SIZE,
};
