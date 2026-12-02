'use strict';

const { controllerHandler } = require('../../controllers/controllerHandler');
const { sendSuccess } = require('../../utils/response');
const { getOverviewSummary } = require('./overview.service');

const getSummary = controllerHandler('overview.summary', async (_req, res) => {
  sendSuccess(res, await getOverviewSummary());
});

module.exports = {
  getSummary,
};
