'use strict';

const { ACCESS_LEVELS, SCREEN_KEYS } = require('../../config/constants');
const { requireAccess } = require('../../middleware/requireAccess');
const { createMasterRouter } = require('../../routes/createMasterRouter');
const { deleteUserMfa } = require('./users.controller');
const { createUserBodySchema, listUsersQuerySchema, updateUserBodySchema } = require('./users.schemas');
const { createUser, editUser, getUserPage, removeUser } = require('./users.service');

const usersRouter = createMasterRouter({
  name: 'users',
  screen: SCREEN_KEYS.users,
  listQuerySchema: listUsersQuerySchema,
  bodySchema: createUserBodySchema,
  updateSchema: updateUserBodySchema,
  getPage: getUserPage,
  create: createUser,
  edit: editUser,
  remove: removeUser,
});

usersRouter.delete('/:id/mfa', requireAccess(SCREEN_KEYS.users, ACCESS_LEVELS.write), deleteUserMfa);

module.exports = {
  usersRouter,
};
