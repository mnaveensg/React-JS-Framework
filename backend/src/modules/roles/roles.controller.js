'use strict';

const { controllerHandler } = require('../../controllers/controllerHandler');
const { sendSuccess } = require('../../utils/response');
const { listRoleOptions } = require('./roles.repository');
const { roleOptionsQuerySchema } = require('./roles.schemas');

/** Dropdown source for forms in other screens; any authenticated session may read it. */
const getRoleOptions = controllerHandler('roles.options', async (req, res) => {
  const { departmentId } = roleOptionsQuerySchema.parse(req.query);
  sendSuccess(res, await listRoleOptions(departmentId));
});

module.exports = {
  getRoleOptions,
};
