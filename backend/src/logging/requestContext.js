'use strict';

const { AsyncLocalStorage } = require('node:async_hooks');
const { SYSTEM_ACTOR } = require('../config/constants');

const storage = new AsyncLocalStorage();

const runWithContext = (context, work) => storage.run(context, work);

const getContext = () => storage.getStore();

const setContextUser = (user) => {
  const context = storage.getStore();
  if (context) {
    context.userId = user.id;
    context.username = user.username;
  }
};

// Who is performing the current operation. Scripts and background jobs run as "system".
const getActor = () => {
  const context = storage.getStore();
  return { userId: context?.userId ?? null, username: context?.username ?? SYSTEM_ACTOR };
};

module.exports = {
  runWithContext,
  getContext,
  setContextUser,
  getActor,
};
