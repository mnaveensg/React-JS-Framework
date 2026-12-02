'use strict';

const { z } = require('zod');
const { intPageQuerySchema } = require('../../db/pagination');

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

const departmentBodySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: optionalText(500),
  isActive: z.boolean().default(true),
});

const listDepartmentsQuerySchema = intPageQuerySchema;

module.exports = {
  departmentBodySchema,
  listDepartmentsQuerySchema,
};
