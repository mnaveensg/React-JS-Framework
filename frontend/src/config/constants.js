export const ROUTES = {
  home: '/',
  login: '/login',
  forbidden: '/forbidden',
  app: '/app',
  dashboard: '/app/dashboard',
  overview: '/app/overview',
  users: '/app/users',
  roles: '/app/roles',
  departments: '/app/departments',
  roleDepartments: '/app/role-departments',
  screenAccess: '/app/screen-access',
  auditLogs: '/app/audit-logs',
};

// Must match the ScreenKey values seeded in database/migrations/002_seed_reference_data.sql.
export const SCREEN_KEYS = {
  dashboard: 'dashboard',
  overview: 'overview',
  users: 'users',
  roles: 'roles',
  departments: 'departments',
  roleDepartments: 'role-departments',
  screenAccess: 'screen-access',
  auditLogs: 'audit-logs',
};

export const STORAGE_KEYS = {
  theme: 'app.theme',
  sidebarCollapsed: 'app.sidebarCollapsed',
};

export const API_PATHS = {
  login: '/auth/login',
  mfaVerify: '/auth/mfa/verify',
  refresh: '/auth/refresh',
  logout: '/auth/logout',
  me: '/auth/me',
  users: '/users',
  roles: '/roles',
  roleOptions: '/roles/options',
  departments: '/departments',
  departmentOptions: '/departments/options',
  roleDepartments: '/role-departments',
  screenAccess: '/screen-access/roles',
  overviewSummary: '/overview/summary',
  auditLogs: '/audit-logs',
  notifications: '/notifications',
};

export const TOKEN_REFRESH_HINT_HEADER = 'x-token-refresh-hint';

export const PAGE_SIZE = 30;
export const TABLE_ROW_HEIGHT = 60;
export const SEARCH_DEBOUNCE_MS = 350;
export const NOTIFICATION_POLL_MS = 60_000;
export const TOAST_DURATION_MS = 4500;

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'தமிழ்' },
];

// Error codes the API returns that the client reacts to (see backend AppError ERROR_CODES).
export const API_ERROR_CODES = {
  tokenExpired: 'TOKEN_EXPIRED',
  refreshTokenRotated: 'REFRESH_TOKEN_ROTATED',
  validation: 'VALIDATION_ERROR',
  duplicate: 'DUPLICATE',
  networkError: 'NETWORK_ERROR',
};
