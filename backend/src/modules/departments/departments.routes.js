'use strict';

const { SCREEN_KEYS } = require('../../config/constants');
const { createMasterRouter } = require('../../routes/createMasterRouter');
const { getDepartmentOptions } = require('./departments.controller');
const { departmentBodySchema, listDepartmentsQuerySchema } = require('./departments.schemas');
const { createDepartment, editDepartment, getDepartmentPage, removeDepartment } = require('./departments.service');

const departmentsRouter = createMasterRouter({
  name: 'departments',
  screen: SCREEN_KEYS.departments,
  listQuerySchema: listDepartmentsQuerySchema,
  bodySchema: departmentBodySchema,
  getPage: getDepartmentPage,
  create: createDepartment,
  edit: editDepartment,
  remove: removeDepartment,
});

// Dropdown source for forms in other screens, so it only needs a valid session.
departmentsRouter.get('/options', getDepartmentOptions);

module.exports = {
  departmentsRouter,
};
