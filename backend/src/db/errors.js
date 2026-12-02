'use strict';

const { AppError, ERROR_CODES } = require('../utils/AppError');

const SQL_UNIQUE_INDEX_VIOLATION = 2601;
const SQL_UNIQUE_CONSTRAINT_VIOLATION = 2627;
const MEMORY_DUPLICATE = 'MEMORY_DUPLICATE';

const isUniqueViolation = (error) => {
  const code = typeof error === 'object' && error !== null && 'number' in error ? Number(error.number) : undefined;
  return code === SQL_UNIQUE_INDEX_VIOLATION || code === SQL_UNIQUE_CONSTRAINT_VIOLATION;
};

/** Stand-in for a unique-index violation when the in-memory store is used (DB_ENABLED=false). */
const memoryDuplicateError = (message) => Object.assign(new Error(message), { code: MEMORY_DUPLICATE });

/** Use as `throw toDuplicateError(error, 'Department name already exists')` - unknown errors pass through unchanged. */
const toDuplicateError = (error, message) =>
  isUniqueViolation(error) || error?.code === MEMORY_DUPLICATE ? AppError.conflict(message, ERROR_CODES.duplicate) : error;

module.exports = {
  isUniqueViolation,
  memoryDuplicateError,
  toDuplicateError,
};
