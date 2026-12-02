'use strict';

const { z } = require('zod');
const { MAX_INT32 } = require('../../config/constants');

const MAX_SCREENS_PER_REQUEST = 200;

const roleIdParamSchema = z.object({ roleId: z.coerce.number().int().positive().max(MAX_INT32) });

const permissionSchema = z
  .object({
    screenId: z.number().int().positive().max(MAX_INT32),
    canRead: z.boolean(),
    canWrite: z.boolean(),
  })
  // Write access implies read access, enforced here and again by a CHECK constraint in the database.
  .transform((permission) => ({ ...permission, canRead: permission.canRead || permission.canWrite }));

const saveScreenAccessBodySchema = z.object({
  permissions: z
    .array(permissionSchema)
    .max(MAX_SCREENS_PER_REQUEST)
    .refine((items) => new Set(items.map((item) => item.screenId)).size === items.length, 'Duplicate screenId in permissions'),
});

module.exports = {
  roleIdParamSchema,
  saveScreenAccessBodySchema,
};
