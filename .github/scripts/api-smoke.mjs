// End-to-end check of the running API (used by CI; also runnable locally against a dev server).
//   API_URL=http://127.0.0.1:4000/api/v1 ADMIN_USERNAME=admin ADMIN_PASSWORD=... node .github/scripts/api-smoke.mjs
// It creates, edits and removes its own uniquely named records, so it is safe to re-run.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

const API = process.env.API_URL ?? 'http://127.0.0.1:4000/api/v1';
const ADMIN = { username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD };
const REUSE_WAIT_MS = Number(process.env.REFRESH_REUSE_GRACE_SECONDS ?? 10) * 1000 + 500;
assert.ok(ADMIN.username && ADMIN.password, 'ADMIN_USERNAME and ADMIN_PASSWORD are required');

const suffix = randomBytes(3).toString('hex');
const USER_PASSWORD = `Smoke-${randomBytes(6).toString('hex')}-Aa1`;

const call = async (method, path, { token, body, cookie } = {}) => {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  const json = text ? JSON.parse(text) : null;
  const refreshCookie = response.headers.getSetCookie().find((value) => value.startsWith('refresh_token='))?.split(';')[0];
  return { status: response.status, json, data: json?.data, code: json?.error?.code, refreshCookie, headers: response.headers };
};

const expect = (response, status, label) => {
  assert.equal(response.status, status, `${label}: expected ${status}, got ${response.status} ${JSON.stringify(response.json)}`);
  console.log(`ok  ${label}`);
  return response;
};

const login = async (credentials, label) => {
  const response = expect(await call('POST', '/auth/login', { body: credentials }), 200, label);
  assert.ok(response.data.accessToken && response.refreshCookie, `${label}: tokens missing`);
  return { token: response.data.accessToken, cookie: response.refreshCookie, profile: response.data.profile };
};

// --- health and authentication ---
expect(await call('GET', '/health/ready'), 200, 'readiness (database and redis reachable)');
const wrong = expect(await call('POST', '/auth/login', { body: { ...ADMIN, password: 'definitely-wrong' } }), 401, 'login with wrong password is rejected');
assert.equal(wrong.code, 'INVALID_CREDENTIALS');
expect(await call('GET', '/users'), 401, 'API without token is rejected');
const admin = await login(ADMIN, 'admin login');
assert.equal(admin.profile.permissions.users.write, true);

// --- master data CRUD with audit ---
const department = expect(await call('POST', '/departments', { token: admin.token, body: { name: `Smoke Dept ${suffix}`, description: 'ci' } }), 201, 'create department').data;
const role = expect(await call('POST', '/roles', { token: admin.token, body: { name: `Smoke Role ${suffix}` } }), 201, 'create role').data;
expect(await call('POST', '/role-departments', { token: admin.token, body: { roleId: role.id, departmentId: department.id } }), 201, 'map role to department');
const duplicate = await call('POST', '/role-departments', { token: admin.token, body: { roleId: role.id, departmentId: department.id } });
assert.equal(duplicate.status, 409, 'duplicate mapping must be a conflict');
console.log('ok  duplicate mapping rejected');

const username = `smoke_${suffix}`;
const user = expect(
  await call('POST', '/users', {
    token: admin.token,
    body: { username, password: USER_PASSWORD, fullName: 'Smoke User', email: `${username}@example.com`, departmentId: department.id, roleId: role.id },
  }),
  201,
  'create user',
).data;
const unmapped = await call('POST', '/users', {
  token: admin.token,
  body: { username: `${username}_b`, password: USER_PASSWORD, fullName: 'X', email: `${username}_b@example.com`, departmentId: admin.profile.user.departmentId, roleId: role.id },
});
assert.equal(unmapped.code, 'ROLE_NOT_MAPPED_TO_DEPARTMENT', 'role must be mapped to the department');
console.log('ok  unmapped role/department rejected');

const found = expect(await call('GET', `/users?search=${username}`, { token: admin.token }), 200, 'search users (prefix, keyset page)');
assert.ok(found.data.some((row) => row.id === user.id));
expect(await call('PUT', `/users/${user.id}`, { token: admin.token, body: { fullName: 'Smoke User Edited', email: user.email, departmentId: department.id, roleId: role.id, isActive: true } }), 200, 'edit user');
const audit = expect(await call('GET', '/audit-logs?entityType=USER&limit=20', { token: admin.token }), 200, 'audit log list').data;
assert.ok(audit.some((entry) => entry.entityId === String(user.id) && entry.action === 'CREATE'), 'create is audited');
assert.ok(audit.some((entry) => entry.entityId === String(user.id) && entry.action === 'UPDATE'), 'edit is audited');

// --- authorisation: a new role has no access until it is granted ---
const member = await login({ username, password: USER_PASSWORD }, 'new user login');
assert.deepEqual(member.profile.menu, [], 'new role sees no screens');
expect(await call('GET', '/users', { token: member.token }), 403, 'user without screen access gets 403');
const notifications = expect(await call('GET', '/notifications', { token: member.token }), 200, 'notifications list').data;
assert.ok(notifications.some((n) => n.messageKey === 'notifications.welcome.message'), 'welcome notification exists');

const matrix = expect(await call('GET', `/screen-access/roles/${role.id}`, { token: admin.token }), 200, 'read screen access matrix').data;
const dashboard = matrix.screens.find((screen) => screen.screenKey === 'dashboard');
expect(await call('PUT', `/screen-access/roles/${role.id}`, { token: admin.token, body: { permissions: [{ screenId: dashboard.screenId, canRead: true, canWrite: false }] } }), 200, 'grant dashboard read');
expect(await call('GET', '/overview/summary', { token: member.token }), 200, 'grant takes effect immediately (cache invalidated)');
expect(await call('POST', '/departments', { token: member.token, body: { name: 'nope' } }), 403, 'read-only user cannot write');

// --- refresh token rotation and reuse detection ---
const rotated = expect(await call('POST', '/auth/refresh', { cookie: member.cookie }), 200, 'refresh rotates the token');
assert.notEqual(rotated.refreshCookie, member.cookie);
await sleep(REUSE_WAIT_MS);
const reused = await call('POST', '/auth/refresh', { cookie: member.cookie });
assert.equal(reused.code, 'REFRESH_TOKEN_REUSED', 'replaying an old refresh token is detected');
console.log('ok  refresh token reuse detected');
expect(await call('POST', '/auth/refresh', { cookie: rotated.refreshCookie }), 401, 'reuse revokes the whole session');
expect(await call('GET', '/auth/me', { token: rotated.data.accessToken }), 401, 'access token of a revoked session is rejected');

// --- logout revokes the access token immediately ---
const second = await login(ADMIN, 'second admin session');
expect(await call('POST', '/auth/logout', { token: second.token, cookie: second.cookie }), 204, 'logout');
const afterLogout = await call('GET', '/auth/me', { token: second.token });
assert.equal(afterLogout.code, 'SESSION_REVOKED', 'token is dead right after logout');
console.log('ok  token revoked on logout');

// --- cleanup (also exercises delete guards) ---
const member2 = await login({ username, password: USER_PASSWORD }, 'fresh session for the user about to be deleted');
const inUse = await call('DELETE', `/roles/${role.id}`, { token: admin.token });
assert.equal(inUse.code, 'IN_USE', 'role with users cannot be deleted');
expect(await call('DELETE', `/users/${user.id}`, { token: admin.token }), 204, 'delete user');
const stillBlocked = await call('GET', '/auth/me', { token: member2.token });
assert.equal(stillBlocked.status, 401, 'deleted user is locked out immediately');
const mappings = (await call('GET', `/role-departments?roleId=${role.id}`, { token: admin.token })).data;
for (const mapping of mappings) expect(await call('DELETE', `/role-departments/${mapping.id}`, { token: admin.token }), 204, 'remove mapping');
expect(await call('DELETE', `/roles/${role.id}`, { token: admin.token }), 204, 'delete role');
expect(await call('DELETE', `/departments/${department.id}`, { token: admin.token }), 204, 'delete department');
console.log('\nAPI smoke test passed');
