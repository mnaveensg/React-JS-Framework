'use strict';

const { controllerHandler } = require('../../controllers/controllerHandler');
const { idParamSchema } = require('../../db/pagination');
const { sendNoContent } = require('../../utils/response');
const { resetUserMfa } = require('./users.service');

/** Administrator action: unlinks the Google account and recovery codes so the user enrols again at next sign-in. */
const deleteUserMfa = controllerHandler('users.reset_mfa', async (req, res) => {
  const { id } = idParamSchema.parse(req.params);
  await resetUserMfa(id);
  sendNoContent(res);
});

module.exports = {
  deleteUserMfa,
};
