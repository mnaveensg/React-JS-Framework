// Development-only stand-in for the API, so the UI can be used without SQL Server or Redis.
// Data lives in memory and resets on restart. Never deploy this. Run: npm run mock
import crypto from 'node:crypto';
import http from 'node:http';

const PORT = Number(process.env.PORT ?? 4000);
const ADMIN_USERNAME = process.env.MOCK_ADMIN_USERNAME ?? 'admin';
const ADMIN_PASSWORD = process.env.MOCK_ADMIN_PASSWORD ?? 'Admin@12345';
const ACCESS_TTL_MS = 24 * 60 * 60 * 1000;
// MOCK_MFA=1 adds the second sign-in step; only the recovery-code path works here (no Google in the mock).
const MOCK_MFA = process.env.MOCK_MFA === '1';
const MOCK_RECOVERY_CODE = 'ABCD-EFGH-JKLM';

const SCREENS = [
  ['dashboard', 'nav.dashboard', '/app/dashboard', 'main', 10],
  ['overview', 'nav.overview', '/app/overview', 'admin', 20],
  ['users', 'nav.users', '/app/users', 'admin', 30],
  ['roles', 'nav.roles', '/app/roles', 'admin', 40],
  ['departments', 'nav.departments', '/app/departments', 'admin', 50],
  ['role-departments', 'nav.roleDepartments', '/app/role-departments', 'admin', 60],
  ['screen-access', 'nav.screenAccess', '/app/screen-access', 'admin', 70],
  ['audit-logs', 'nav.auditLogs', '/app/audit-logs', 'admin', 80],
];

const hoursAgo = (hours) => new Date(Date.now() - hours * 3600e3).toISOString();
const audit = (by, hours) => ({ createdBy: by, createdAt: hoursAgo(hours), updatedBy: null, updatedAt: null });

const departments = ['IT', 'Finance', 'HR', 'Operations', 'Legal'].map((name, index) => ({
  id: index + 1,
  name,
  description: `${name} department`,
  isActive: true,
  ...audit('system', 400 - index),
}));
const roles = [
  { id: 1, name: 'Admin', description: 'System administrator', isActive: true, isSystem: true, ...audit('system', 500) },
  ...['Manager', 'Auditor', 'Operator', 'Viewer'].map((name, index) => ({
    id: index + 2,
    name,
    description: `${name} role`,
    isActive: true,
    isSystem: false,
    ...audit('admin', 300 - index),
  })),
];
const mappings = roles.flatMap((role) =>
  departments.slice(0, role.id === 1 ? 1 : 3).map((department) => ({ roleId: role.id, departmentId: department.id })),
).map((pair, index) => ({ id: index + 1, ...pair, createdBy: 'system', createdAt: hoursAgo(300 - index) }));

const users = Array.from({ length: 200 }, (_, index) => {
  const id = index + 1;
  const department = id === 1 ? departments[0] : departments[id % departments.length];
  const role = id === 1 ? roles[0] : roles[1 + (id % (roles.length - 1))];
  return {
    id,
    username: id === 1 ? ADMIN_USERNAME : `user${id}`,
    fullName: id === 1 ? 'System Administrator' : `Demo User ${id}`,
    email: id === 1 ? 'admin@example.com' : `user${id}@example.com`,
    departmentId: department.id,
    roleId: role.id,
    isActive: id % 9 !== 0,
    lastLoginAt: id % 3 ? hoursAgo(id % 72) : null,
    mfaEnrolled: id % 3 === 0,
    ...audit('admin', 200 - (id % 150)),
  };
});

const auditLogs = Array.from({ length: 120 }, (_, index) => ({
  id: String(120 - index),
  entityType: ['USER', 'ROLE', 'DEPARTMENT'][index % 3],
  entityId: String(index + 1),
  action: ['CREATE', 'UPDATE', 'DELETE'][index % 3],
  oldValues: index % 3 ? JSON.stringify({ name: 'before' }) : null,
  newValues: JSON.stringify({ name: 'after', isActive: true }),
  performedBy: 'admin',
  performedAt: hoursAgo(index),
  ipAddress: '127.0.0.1',
  requestId: crypto.randomUUID(),
}));

const notifications = Array.from({ length: 30 }, (_, index) => ({
  id: String(30 - index),
  type: ['info', 'success', 'warning'][index % 3],
  titleKey: ['notifications.welcome.title', 'notifications.userUpdated.title', 'notifications.accessChanged.title'][index % 3],
  messageKey: ['notifications.welcome.message', 'notifications.userUpdated.message', 'notifications.accessChanged.message'][index % 3],
  params: { by: 'admin' },
  isRead: index > 3,
  createdAt: hoursAgo(index * 2),
}));

const access = new Map(); // roleId -> Map(screenKey -> { read, write })
for (const role of roles) {
  access.set(role.id, new Map(SCREENS.map(([key], index) => [key, { read: role.id === 1 || index < 3, write: role.id === 1 || index < 1 }])));
}

const view = {
  user: (user) => ({
    ...user,
    departmentName: departments.find((d) => d.id === user.departmentId)?.name ?? '',
    roleName: roles.find((r) => r.id === user.roleId)?.name ?? '',
  }),
  role: (role) => ({
    ...role,
    userCount: users.filter((u) => u.roleId === role.id).length,
    departmentCount: mappings.filter((m) => m.roleId === role.id).length,
  }),
  department: (department) => ({
    ...department,
    userCount: users.filter((u) => u.departmentId === department.id).length,
    roleCount: mappings.filter((m) => m.departmentId === department.id).length,
  }),
  mapping: (mapping) => ({
    ...mapping,
    roleName: roles.find((r) => r.id === mapping.roleId)?.name ?? '',
    departmentName: departments.find((d) => d.id === mapping.departmentId)?.name ?? '',
    userCount: users.filter((u) => u.roleId === mapping.roleId && u.departmentId === mapping.departmentId).length,
  }),
};

const profile = () => {
  const grants = access.get(1);
  return {
    user: { ...view.user(users[0]) },
    permissions: Object.fromEntries(SCREENS.map(([key]) => [key, grants.get(key)])),
    menu: SCREENS.map(([screenKey, nameKey, route, menuGroup, sortOrder]) => ({ screenKey, nameKey, route, menuGroup, sortOrder })),
  };
};

const accessTokens = new Map();
const refreshTokens = new Set();

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(body === undefined ? undefined : JSON.stringify(body));
};
const fail = (res, status, code, message) => send(res, status, { success: false, error: { code, message, requestId: crypto.randomUUID() } });

const startSession = (res) => {
  const accessToken = crypto.randomBytes(24).toString('hex');
  const refreshToken = crypto.randomBytes(24).toString('hex');
  accessTokens.set(accessToken, Date.now() + ACCESS_TTL_MS);
  refreshTokens.add(refreshToken);
  const expiresAt = new Date(Date.now() + ACCESS_TTL_MS).toISOString();
  send(
    res,
    200,
    { success: true, data: { tokenType: 'Bearer', accessToken, accessTokenExpiresAt: expiresAt, refreshTokenExpiresAt: expiresAt, profile: profile() } },
    { 'Set-Cookie': `refresh_token=${refreshToken}; HttpOnly; Path=/api/v1/auth; SameSite=Strict` },
  );
};

const page = (res, rows, query, filter = () => true) => {
  const limit = Math.min(Number(query.get('limit') ?? 30), 100);
  const cursor = query.get('cursor');
  const search = (query.get('search') ?? '').toLowerCase();
  const matches = rows
    .filter((row) => filter(row, query) && (!search || JSON.stringify(row).toLowerCase().includes(search)))
    .sort((a, b) => Number(b.id) - Number(a.id));
  const afterCursor = cursor ? matches.filter((row) => Number(row.id) < Number(cursor)) : matches;
  const items = afterCursor.slice(0, limit);
  const nextCursor = afterCursor.length > limit ? String(items[items.length - 1].id) : null;
  send(res, 200, { success: true, data: items, meta: { nextCursor, ...(cursor ? {} : { total: matches.length }) } });
};

const ok = (res, data, status = 200) => send(res, status, { success: true, data });
const nextId = (rows) => rows.reduce((max, row) => Math.max(max, Number(row.id)), 0) + 1;
const record = (entityType, entityId, action, newValues) =>
  auditLogs.unshift({
    id: String(nextId(auditLogs.map((a) => ({ id: a.id })))),
    entityType,
    entityId: String(entityId),
    action,
    oldValues: null,
    newValues: JSON.stringify(newValues ?? {}),
    performedBy: 'admin',
    performedAt: new Date().toISOString(),
    ipAddress: '127.0.0.1',
    requestId: crypto.randomUUID(),
  });

const crud = (res, method, id, body, { rows, entityType, make }) => {
  if (method === 'POST') {
    const created = { id: nextId(rows), ...make(body), createdBy: 'admin', createdAt: new Date().toISOString(), updatedBy: null, updatedAt: null };
    rows.push(created);
    record(entityType, created.id, 'CREATE', body);
    return ok(res, created, 201);
  }
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0) return fail(res, 404, 'NOT_FOUND', 'Not found');
  if (method === 'PUT') {
    rows[index] = { ...rows[index], ...make(body), updatedBy: 'admin', updatedAt: new Date().toISOString() };
    record(entityType, id, 'UPDATE', body);
    return ok(res, rows[index]);
  }
  if (rows[index].isSystem) return fail(res, 403, 'PROTECTED_RESOURCE', 'System items cannot be deleted');
  rows.splice(index, 1);
  record(entityType, id, 'DELETE');
  return send(res, 204);
};

const named = (body) => ({ name: body.name, description: body.description || null, isActive: body.isActive !== false });

const handle = (req, res, body) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname.replace(/^\/api\/v1/, '');
  const query = url.searchParams;
  const cookies = Object.fromEntries((req.headers.cookie ?? '').split(';').filter(Boolean).map((part) => part.trim().split('=')));

  if (path === '/health/live') return ok(res, { status: 'ok' });
  if (path === '/health/ready') return ok(res, { status: 'ready', database: true, databaseMode: 'mock', cache: true, cacheMode: 'mock' });

  if (path === '/auth/login' && req.method === 'POST') {
    if (body.username !== ADMIN_USERNAME || body.password !== ADMIN_PASSWORD) {
      return fail(res, 401, 'INVALID_CREDENTIALS', 'Invalid username or password');
    }
    if (!MOCK_MFA) return startSession(res);
    return ok(res, { mfaRequired: true, mfaToken: crypto.randomBytes(24).toString('hex'), mfaTokenExpiresAt: new Date(Date.now() + 300_000).toISOString(), nonce: crypto.randomUUID(), enrolled: true });
  }
  if (path === '/auth/mfa/verify' && req.method === 'POST') {
    return String(body.recoveryCode ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase() === MOCK_RECOVERY_CODE.replace(/-/g, '') ? startSession(res) : fail(res, 401, 'MFA_INVALID', 'Verification failed');
  }
  if (path === '/auth/refresh' && req.method === 'POST') {
    if (!refreshTokens.has(cookies.refresh_token)) return fail(res, 401, 'REFRESH_TOKEN_INVALID', 'Invalid refresh token');
    refreshTokens.delete(cookies.refresh_token);
    return startSession(res);
  }
  if (path === '/auth/logout') return send(res, 204, undefined, { 'Set-Cookie': 'refresh_token=; Max-Age=0; Path=/api/v1/auth' });

  const token = (req.headers.authorization ?? '').replace('Bearer ', '');
  if (!accessTokens.has(token)) return fail(res, 401, 'TOKEN_MISSING', 'Sign in required');
  if (accessTokens.get(token) < Date.now()) return fail(res, 401, 'TOKEN_EXPIRED', 'Token expired');

  const id = Number(path.split('/')[2]);
  if (path === '/auth/me') return ok(res, profile());
  if (path === '/overview/summary') {
    return ok(res, { users: users.length, activeUsers: users.filter((u) => u.isActive).length, roles: roles.length, departments: departments.length, mappings: mappings.length });
  }
  if (path === '/roles/options') return ok(res, roles.filter((r) => r.isActive).map(({ id: roleId, name }) => ({ id: roleId, name })));
  if (path === '/departments/options') return ok(res, departments.map(({ id: departmentId, name }) => ({ id: departmentId, name })));

  if (req.method === 'DELETE' && /^\/users\/\d+\/mfa$/.test(path)) {
    const user = users.find((u) => u.id === id);
    if (!user?.mfaEnrolled) return fail(res, 409, 'CONFLICT', 'This user has not enrolled in MFA');
    user.mfaEnrolled = false;
    return send(res, 204);
  }
  if (path === '/users' || path.startsWith('/users/')) {
    if (req.method === 'GET') {
      return page(res, users.map(view.user), query, (row, q) =>
        (!q.get('departmentId') || row.departmentId === Number(q.get('departmentId'))) && (!q.get('roleId') || row.roleId === Number(q.get('roleId'))));
    }
    if (req.method === 'POST' && users.some((u) => u.username === body.username)) return fail(res, 409, 'DUPLICATE', 'Username exists');
    const make = (b) => ({ username: b.username ?? undefined, fullName: b.fullName, email: b.email, departmentId: b.departmentId, roleId: b.roleId, isActive: b.isActive !== false, lastLoginAt: null });
    return crud(res, req.method, id, body, { rows: users, entityType: 'USER', make: (b) => Object.fromEntries(Object.entries(make(b)).filter(([, v]) => v !== undefined)) });
  }
  if (path === '/roles' || path.startsWith('/roles/')) {
    if (req.method === 'GET') return page(res, roles.map(view.role), query);
    return crud(res, req.method, id, body, { rows: roles, entityType: 'ROLE', make: named });
  }
  if (path === '/departments' || path.startsWith('/departments/')) {
    if (req.method === 'GET') return page(res, departments.map(view.department), query);
    return crud(res, req.method, id, body, { rows: departments, entityType: 'DEPARTMENT', make: named });
  }
  if (path === '/role-departments' || path.startsWith('/role-departments/')) {
    if (req.method === 'GET') return page(res, mappings.map(view.mapping), query);
    if (req.method === 'POST' && mappings.some((m) => m.roleId === body.roleId && m.departmentId === body.departmentId)) {
      return fail(res, 409, 'DUPLICATE', 'Already mapped');
    }
    return crud(res, req.method, id, body, { rows: mappings, entityType: 'ROLE_DEPARTMENT', make: (b) => ({ roleId: b.roleId, departmentId: b.departmentId }) });
  }

  if (path.startsWith('/screen-access/roles/')) {
    const roleId = Number(path.split('/')[3]);
    const role = roles.find((r) => r.id === roleId);
    if (!role) return fail(res, 404, 'NOT_FOUND', 'Role not found');
    const grants = access.get(roleId);
    if (req.method === 'PUT') {
      if (role.isSystem) return fail(res, 403, 'PROTECTED_RESOURCE', 'System role access cannot be changed');
      for (const permission of body.permissions ?? []) {
        const screen = SCREENS[permission.screenId - 1];
        if (screen) grants.set(screen[0], { read: permission.canRead || permission.canWrite, write: permission.canWrite });
      }
      record('SCREEN_ACCESS', roleId, 'UPDATE', body);
    }
    return ok(res, {
      role: { id: role.id, name: role.name, isSystem: role.isSystem },
      screens: SCREENS.map(([screenKey, nameKey, , menuGroup, sortOrder], index) => ({
        screenId: index + 1, screenKey, nameKey, menuGroup, sortOrder, canRead: grants.get(screenKey).read, canWrite: grants.get(screenKey).write,
      })),
    });
  }

  if (path === '/audit-logs') return page(res, auditLogs, query, (row, q) => !q.get('entityType') || row.entityType === q.get('entityType'));
  if (path === '/notifications/unread-count') return ok(res, { count: notifications.filter((n) => !n.isRead).length });
  if (path === '/notifications/read-all') {
    notifications.forEach((n) => { n.isRead = true; });
    return send(res, 204);
  }
  if (/^\/notifications\/\d+\/read$/.test(path)) {
    const found = notifications.find((n) => n.id === path.split('/')[2]);
    if (found) found.isRead = true;
    return send(res, 204);
  }
  if (path === '/notifications') return page(res, notifications, query);

  return fail(res, 404, 'NOT_FOUND', `No mock route for ${req.method} ${path}`);
};

http
  .createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      try {
        handle(req, res, raw ? JSON.parse(raw) : {});
      } catch (error) {
        process.stderr.write(`mock error: ${error.stack}\n`);
        fail(res, 500, 'INTERNAL_ERROR', 'Mock server error');
      }
    });
  })
  .listen(PORT, '127.0.0.1', () => {
    process.stdout.write(`Mock API on http://localhost:${PORT}/api/v1\nSign in: ${ADMIN_USERNAME} / ${ADMIN_PASSWORD}\n`);
  });
