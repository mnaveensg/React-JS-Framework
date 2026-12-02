'use strict';

const { SCREEN_KEYS } = require('../../config/constants');
const { createMasterRouter } = require('../../routes/createMasterRouter');
const { getRoleOptions } = require('./roles.controller');
const { listRolesQuerySchema, roleBodySchema } = require('./roles.schemas');
const { createRole, editRole, getRolePage, removeRole } = require('./roles.service');

const rolesRouter = createMasterRouter({
  name: 'roles',
  screen: SCREEN_KEYS.roles,
  listQuerySchema: listRolesQuerySchema,
  bodySchema: roleBodySchema,
  getPage: getRolePage,
  create: createRole,
  edit: editRole,
  remove: removeRole,
});

// Dropdown source for forms in other screens, so it only needs a valid session.
rolesRouter.get('/options', getRoleOptions);

module.exports = {
  rolesRouter,
};
