'use strict';

const { Router } = require('express');
const { getLiveness, getReadiness } = require('./health.controller');

const healthRouter = Router();

healthRouter.get('/live', getLiveness);
healthRouter.get('/ready', getReadiness);

module.exports = {
  healthRouter,
};
