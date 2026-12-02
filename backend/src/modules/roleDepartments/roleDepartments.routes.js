'use strict';

const { Router } = require('express');
const { ACCESS_LEVELS, SCREEN_KEYS } = require('../../config/constants');
const { requireAccess, requireAnyAccess } = require('../../middleware/requireAccess');
const { createRoleDepartmentMapping, listRoleDepartments, removeRoleDepartmentMapping } = require('./roleDepartments.controller');

const { read, write } = ACCESS_LEVELS;
const screen = SCREEN_KEYS.roleDepartments;
// The read-only overview screen shows the same lists, so read access to either screen is enough.
const listAccess = requireAnyAccess([screen, SCREEN_KEYS.overview], read);

const roleDepartmentsRouter = Router();

roleDepartmentsRouter.get('/', listAccess, listRoleDepartments);
roleDepartmentsRouter.post('/', requireAccess(screen, write), createRoleDepartmentMapping);
roleDepartmentsRouter.delete('/:id', requireAccess(screen, write), removeRoleDepartmentMapping);

module.exports = {
  roleDepartmentsRouter,
};
