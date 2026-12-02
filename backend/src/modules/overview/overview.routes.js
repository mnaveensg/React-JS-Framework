'use strict';

const { Router } = require('express');
const { ACCESS_LEVELS, SCREEN_KEYS } = require('../../config/constants');
const { requireAnyAccess } = require('../../middleware/requireAccess');
const { getSummary } = require('./overview.controller');

const overviewRouter = Router();

// The dashboard and the overview screen both show these counts, so read access to either is enough.
overviewRouter.get('/summary', requireAnyAccess([SCREEN_KEYS.dashboard, SCREEN_KEYS.overview], ACCESS_LEVELS.read), getSummary);

module.exports = {
  overviewRouter,
};
