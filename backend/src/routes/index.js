'use strict';

const { Router } = require('express');
const { authenticate } = require('../middleware/authenticate');
const { auditRouter } = require('../modules/audit/audit.routes');
const { authProtectedRouter, authPublicRouter } = require('../modules/auth/auth.routes');
const { departmentsRouter } = require('../modules/departments/departments.routes');
const { healthRouter } = require('../modules/health/health.routes');
const { notificationsRouter } = require('../modules/notifications/notifications.routes');
const { overviewRouter } = require('../modules/overview/overview.routes');
const { roleDepartmentsRouter } = require('../modules/roleDepartments/roleDepartments.routes');
const { rolesRouter } = require('../modules/roles/roles.routes');
const { screenAccessRouter } = require('../modules/screenAccess/screenAccess.routes');
const { usersRouter } = require('../modules/users/users.routes');

/** Every API route is registered here, so the full surface area is visible in one file. */
const apiRouter = Router();

// Public: reachable without a session, so a client can establish or recover one (health checks, login, refresh, MFA, logout).
apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authPublicRouter);

// Everything below this line is triggered only after a successful login: one authentication gate for the whole
// protected API, instead of each module repeating `router.use(authenticate)`.
apiRouter.use(authenticate);

apiRouter.use('/auth', authProtectedRouter);
apiRouter.use('/users', usersRouter);
apiRouter.use('/roles', rolesRouter);
apiRouter.use('/departments', departmentsRouter);
apiRouter.use('/role-departments', roleDepartmentsRouter);
apiRouter.use('/screen-access', screenAccessRouter);
apiRouter.use('/overview', overviewRouter);
apiRouter.use('/audit-logs', auditRouter);
apiRouter.use('/notifications', notificationsRouter);

module.exports = {
  apiRouter,
};
