'use strict';

const { controllerHandler } = require('../../controllers/controllerHandler');
const { idParamSchema } = require('../../db/pagination');
const { HTTP_STATUS } = require('../../utils/httpStatus');
const { sendNoContent, sendSuccess } = require('../../utils/response');
const { listRoleDepartmentsQuerySchema, roleDepartmentBodySchema } = require('./roleDepartments.schemas');
const { createRoleDepartment, getRoleDepartmentPage, removeRoleDepartment } = require('./roleDepartments.service');

const listRoleDepartments = controllerHandler('role_departments.list', async (req, res) => {
  const filters = listRoleDepartmentsQuerySchema.parse(req.query);
  const page = await getRoleDepartmentPage(filters);
  sendSuccess(res, page.items, { meta: { nextCursor: page.nextCursor, total: page.total } });
});

const createRoleDepartmentMapping = controllerHandler('role_departments.create', async (req, res) => {
  sendSuccess(res, await createRoleDepartment(roleDepartmentBodySchema.parse(req.body)), { status: HTTP_STATUS.CREATED });
});

const removeRoleDepartmentMapping = controllerHandler('role_departments.remove', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  await removeRoleDepartment(id);
  sendNoContent(res);
});

module.exports = {
  listRoleDepartments,
  createRoleDepartmentMapping,
  removeRoleDepartmentMapping,
};
