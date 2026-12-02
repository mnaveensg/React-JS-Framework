'use strict';

const { toPage } = require('../../db/pagination');
const { controllerHandler } = require('../../controllers/controllerHandler');
const { sendSuccess } = require('../../utils/response');
const { listAuditLogsQuerySchema } = require('./audit.schemas');
const { listAuditLogs } = require('./audit.repository');

const listAudit = controllerHandler('audit.list', async (req, res) => {
  const filters = listAuditLogsQuerySchema.parse(req.query);
  const page = toPage(await listAuditLogs(filters), filters.limit);
  sendSuccess(res, page.items, { meta: { nextCursor: page.nextCursor } });
});

module.exports = {
  listAudit,
};
