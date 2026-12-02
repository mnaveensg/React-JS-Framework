'use strict';

const { z } = require('zod');
const { intPageQuerySchema } = require('../../db/pagination');
const { MAX_INT32 } = require('../../config/constants');

const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value || null);

const roleBodySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: optionalText(500),
  isActive: z.boolean().default(true),
});

const listRolesQuerySchema = intPageQuerySchema;

const roleOptionsQuerySchema = z.object({
  departmentId: z.coerce.number().int().positive().max(MAX_INT32).optional(),
});

module.exports = {
  roleBodySchema,
  listRolesQuerySchema,
  roleOptionsQuerySchema,
};
