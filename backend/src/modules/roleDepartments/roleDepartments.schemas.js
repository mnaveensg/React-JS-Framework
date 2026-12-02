'use strict';

const { z } = require('zod');
const { MAX_INT32 } = require('../../config/constants');
const { intPageQuerySchema } = require('../../db/pagination');

const id = z.number().int().positive().max(MAX_INT32);

const roleDepartmentBodySchema = z.object({ roleId: id, departmentId: id });

const listRoleDepartmentsQuerySchema = intPageQuerySchema.extend({
  roleId: z.coerce.number().int().positive().max(MAX_INT32).optional(),
  departmentId: z.coerce.number().int().positive().max(MAX_INT32).optional(),
});

module.exports = {
  roleDepartmentBodySchema,
  listRoleDepartmentsQuerySchema,
};
