'use strict';

const { controllerHandler } = require('../../controllers/controllerHandler');
const { sendSuccess } = require('../../utils/response');
const { roleIdParamSchema, saveScreenAccessBodySchema } = require('./screenAccess.schemas');
const { getScreenAccess, saveScreenAccess } = require('./screenAccess.service');

const getScreenAccessForRole = controllerHandler('screen_access.get', async (req, res) => {
  const { roleId } = roleIdParamSchema.parse(req.params);
  sendSuccess(res, await getScreenAccess(roleId));
});

const putScreenAccessForRole = controllerHandler('screen_access.save', async (req, res) => {
  const { roleId } = roleIdParamSchema.parse(req.params);
  sendSuccess(res, await saveScreenAccess(roleId, saveScreenAccessBodySchema.parse(req.body)));
});

module.exports = {
  getScreenAccessForRole,
  putScreenAccessForRole,
};
