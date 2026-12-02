import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { isMfaChallenge, login, refresh } = require('../src/modules/auth/auth.service');
const { verifyAccessToken } = require('../src/utils/tokens');
const { ERROR_CODES } = require('../src/utils/AppError');
const { listRoles, insertRole, findRoleById } = require('../src/modules/roles/roles.repository');
const { listUsers } = require('../src/modules/users/users.repository');
const { listDepartments, insertDepartment } = require('../src/modules/departments/departments.repository');
const { getOverviewSummary } = require('../src/modules/overview/overview.service');
const { listAuditLogs } = require('../src/modules/audit/audit.repository');

const demoClient = { ip: '127.0.0.1', userAgent: 'vitest' };

const signIn = async (password) => {
  const result = await login({ username: 'admin', password }, demoClient);
  if (isMfaChallenge(result)) throw new Error('MFA must not apply when the database is disabled');
  return result;
};

// The in-memory mode never touches the transaction object.
const noTransaction = undefined;

describe('database-disabled authentication', () => {
  it('logs in the demo administrator without database validation', async () => {
    const session = await signIn('Admin@12345');
    const claims = verifyAccessToken(session.accessToken);

    expect(claims).toMatchObject({ userId: 1, username: 'admin' });
    expect(session.profile.user.username).toBe('admin');
  });

  it('rejects invalid demo credentials', async () => {
    await expect(login({ username: 'admin', password: 'wrong-password' }, demoClient)).rejects.toMatchObject({
      code: ERROR_CODES.invalidCredentials,
    });
  });

  it('refreshes a demo session without database validation', async () => {
    const session = await signIn('Admin@12345');
    const refreshed = await refresh(session.refreshToken, demoClient);

    expect(verifyAccessToken(refreshed.accessToken).userId).toBe(1);
    expect(refreshed.profile.user.username).toBe('admin');
  });
});

describe('database-disabled data store', () => {
  it('loads seeded role and department rows', async () => {
    await expect(listRoles({ limit: 30, search: undefined })).resolves.toHaveLength(3);
    await expect(listDepartments({ limit: 30, search: undefined })).resolves.toHaveLength(3);
  });

  it('temporarily stores newly added records', async () => {
    const roleId = await insertRole({ name: 'Temporary Reviewer', description: null, isActive: true }, 'admin', noTransaction);
    const departmentId = await insertDepartment({ name: 'Temporary Quality', description: null, isActive: true }, 'admin', noTransaction);

    expect(await findRoleById(roleId)).toMatchObject({ id: roleId, name: 'Temporary Reviewer' });
    expect((await listDepartments({ limit: 30, search: undefined })).some((department) => department.id === departmentId)).toBe(true);
  });

  it('never exposes password hashes in user rows', async () => {
    const rows = await listUsers({ limit: 30, search: undefined, isActive: undefined });
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row).not.toHaveProperty('passwordHash');
  });

  it('derives dashboard and audit data from memory', async () => {
    const summary = await getOverviewSummary();
    const auditRows = await listAuditLogs({ limit: 30 });

    expect(summary).toMatchObject({ users: 3, roles: 4, departments: 4, mappings: 7 });
    expect(auditRows.length).toBeGreaterThan(0);
  });
});
