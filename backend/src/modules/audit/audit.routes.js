'use strict';

const { Router } = require('express');
const { ACCESS_LEVELS, SCREEN_KEYS } = require('../../config/constants');
const { requireAccess } = require('../../middleware/requireAccess');
const { listAudit } = require('./audit.controller');

const auditRouter = Router();

auditRouter.use(requireAccess(SCREEN_KEYS.auditLogs, ACCESS_LEVELS.read));

auditRouter.get('/', listAudit);

module.exports = {
  auditRouter,
};
