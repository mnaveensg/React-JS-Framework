'use strict';

const { idParamSchema } = require('../db/pagination');
const { HTTP_STATUS } = require('../utils/httpStatus');
const { sendNoContent, sendSuccess } = require('../utils/response');
const { controllerHandler } = require('./controllerHandler');

/** The list / create / update / delete controller actions every master screen shares. */
const createMasterController = (options) => {
  const { name, listQuerySchema, bodySchema, updateSchema, getPage, create, edit, remove } = options;

  return {
    list: controllerHandler(`${name}.list`, async (req, res) => {
      const page = await getPage(listQuerySchema.parse(req.query));
      sendSuccess(res, page.items, { meta: { nextCursor: page.nextCursor, total: page.total } });
    }),

    create: controllerHandler(`${name}.create`, async (req, res) => {
      sendSuccess(res, await create(bodySchema.parse(req.body)), { status: HTTP_STATUS.CREATED });
    }),

    update: controllerHandler(`${name}.update`, async (req, res) => {
      const { id } = idParamSchema.parse(req.params);
      const input = (updateSchema ?? bodySchema).parse(req.body);
      sendSuccess(res, await edit(id, input));
    }),

    remove: controllerHandler(`${name}.remove`, async (req, res) => {
      const { id } = idParamSchema.parse(req.params);
      await remove(id);
      sendNoContent(res);
    }),
  };
};

module.exports = {
  createMasterController,
};
