'use strict';

const { controllerHandler } = require('../../controllers/controllerHandler');
const { sendSuccess } = require('../../utils/response');
const { listDepartmentOptions } = require('./departments.repository');

/** Dropdown source for forms in other screens; any authenticated session may read it. */
const getDepartmentOptions = controllerHandler('departments.options', async (_req, res) => {
  sendSuccess(res, await listDepartmentOptions());
});

module.exports = {
  getDepartmentOptions,
};
