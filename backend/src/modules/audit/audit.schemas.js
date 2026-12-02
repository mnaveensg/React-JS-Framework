'use strict';

const { z } = require('zod');
const { AUDIT_ACTIONS, ENTITY_TYPES } = require('../../config/constants');
const { bigintPageQuerySchema } = require('../../db/pagination');

const enumValues = (source) => Object.values(source);

const listAuditLogsQuerySchema = bigintPageQuerySchema.omit({ search: true }).extend({
  entityType: z.enum(enumValues(ENTITY_TYPES)).optional(),
  action: z.enum(enumValues(AUDIT_ACTIONS)).optional(),
  performedBy: z.string().trim().max(100).optional(),
});

module.exports = {
  listAuditLogsQuerySchema,
};
