'use strict';

const { HTTP_STATUS } = require('./httpStatus');

const sendSuccess = (res, data, options = {}) => {
  res.status(options.status ?? HTTP_STATUS.OK).json({ success: true, data, ...(options.meta ? { meta: options.meta } : {}) });
};

const sendNoContent = (res) => {
  res.status(HTTP_STATUS.NO_CONTENT).end();
};

module.exports = {
  sendSuccess,
  sendNoContent,
};
