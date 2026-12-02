'use strict';

const { AUDIT_ACTIONS, ENTITY_TYPES } = require('../config/constants');
const { env } = require('../config/env');
const { closePool, p, query, withTransaction } = require('../db/database');
const { flushLoggers, logger } = require('../logging/logger');
const { recordAudit } = require('../modules/audit/audit.repository');
const { insertUser } = require('../modules/users/users.repository');
const { passwordSchema } = require('../modules/users/users.schemas');
const { hashPassword } = require('../utils/password');

const ADMIN_ROLE_NAME = 'Admin';
const ADMIN_DEPARTMENT_NAME = 'IT';
const SEED_ACTOR = 'seed-script';

const SQL = {
  idByName: {
    role: `SELECT RoleId AS id FROM dbo.Roles WHERE RoleName = @name AND IsDeleted = 0`,
    department: `SELECT DepartmentId AS id FROM dbo.Departments WHERE DepartmentName = @name AND IsDeleted = 0`,
  },
  userExists: `SELECT UserId AS id FROM dbo.Users WHERE Username = @username AND IsDeleted = 0`,
};

const findId = async (sqlText, name) => {
  const rows = await query(sqlText, { name: p.text(name, 100) });
  const id = rows[0]?.id;
  if (id === undefined) throw new Error(`Reference data "${name}" not found. Run "npm run migrate" first.`);
  return id;
};

const run = async () => {
  const username = env.SEED_ADMIN_USERNAME;
  const password = env.SEED_ADMIN_PASSWORD;
  if (!username || !password) {
    throw new Error('Set SEED_ADMIN_USERNAME and SEED_ADMIN_PASSWORD in the environment before seeding.');
  }
  passwordSchema.parse(password);

  const existing = await query(SQL.userExists, { username: p.text(username, 100) });
  if (existing.length > 0) {
    logger.info('seed.admin_exists', { username });
    return;
  }

  const [roleId, departmentId, passwordHash] = await Promise.all([
    findId(SQL.idByName.role, ADMIN_ROLE_NAME),
    findId(SQL.idByName.department, ADMIN_DEPARTMENT_NAME),
    hashPassword(password),
  ]);

  await withTransaction(async (tx) => {
    const id = await insertUser(
      {
        username,
        passwordHash,
        fullName: 'System Administrator',
        email: env.SEED_ADMIN_EMAIL ?? `${username}@example.com`,
        departmentId,
        roleId,
        isActive: true,
      },
      SEED_ACTOR,
      tx,
    );
    await recordAudit(
      { entityType: ENTITY_TYPES.user, entityId: id, action: AUDIT_ACTIONS.create, newValues: { username, roleId, departmentId } },
      tx,
    );
    logger.info('seed.admin_created', { userId: id, username });
  });
};

run()
  .catch((error) => {
    logger.error('seed.failed', { error });
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
    await flushLoggers();
  });
