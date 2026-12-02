'use strict';

const { z } = require('zod');
const { DEFAULT_PAGE_SIZE, MAX_INT32, MAX_PAGE_SIZE } = require('../config/constants');

const limit = z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE);
const search = z
  .string()
  .trim()
  .max(100)
  .optional()
  .transform((value) => value || undefined);

/** Keyset pagination for tables with an INT primary key. */
const intPageQuerySchema = z.object({
  cursor: z.coerce.number().int().positive().max(MAX_INT32).optional(),
  limit,
  search,
});

/** Keyset pagination for tables with a BIGINT primary key (ids travel as strings, JS numbers lose precision). */
const bigintPageQuerySchema = z.object({
  cursor: z
    .string()
    .regex(/^\d{1,18}$/)
    .optional(),
  limit,
  search,
});

/** Repositories fetch `limit + 1` rows; the extra row only proves another page exists. */
const toPage = (rows, pageLimit, total) => {
  const hasMore = rows.length > pageLimit;
  const items = hasMore ? rows.slice(0, pageLimit) : rows;
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: hasMore && last ? String(last.id) : null,
    ...(total === undefined ? {} : { total }),
  };
};

/** Dropdown entry returned by the lightweight `/options` endpoints. */

const idParamSchema = z.object({ id: z.coerce.number().int().positive().max(MAX_INT32) });

module.exports = {
  intPageQuerySchema,
  bigintPageQuerySchema,
  toPage,
  idParamSchema,
};
