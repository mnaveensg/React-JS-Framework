'use strict';

const { Router } = require('express');
const { ACCESS_LEVELS, SCREEN_KEYS } = require('../config/constants');
const { createMasterController } = require('../controllers/createMasterController');
const { requireAccess, requireAnyAccess } = require('../middleware/requireAccess');

/** The list / create / update / delete endpoints every master screen shares; callers add their own extras on the result. */
const createMasterRouter = (options) => {
  const { screen, ...controllerOptions } = options;
  const controller = createMasterController(controllerOptions);
  const { read, write } = ACCESS_LEVELS;
  // The read-only overview screen shows the same lists, so read access to either screen is enough.
  const listAccess = requireAnyAccess([screen, SCREEN_KEYS.overview], read);
  const router = Router();

  router.get('/', listAccess, controller.list);
  router.post('/', requireAccess(screen, write), controller.create);
  router.put('/:id', requireAccess(screen, write), controller.update);
  router.delete('/:id', requireAccess(screen, write), controller.remove);

  return router;
};

module.exports = {
  createMasterRouter,
};
