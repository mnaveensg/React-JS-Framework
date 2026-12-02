'use strict';

const { Router } = require('express');
const { ACCESS_LEVELS, SCREEN_KEYS } = require('../../config/constants');
const { requireAccess } = require('../../middleware/requireAccess');
const { getScreenAccessForRole, putScreenAccessForRole } = require('./screenAccess.controller');

const { read, write } = ACCESS_LEVELS;
const screen = SCREEN_KEYS.screenAccess;

const screenAccessRouter = Router();

screenAccessRouter.get('/roles/:roleId', requireAccess(screen, read), getScreenAccessForRole);
screenAccessRouter.put('/roles/:roleId', requireAccess(screen, write), putScreenAccessForRole);

module.exports = {
  screenAccessRouter,
};
