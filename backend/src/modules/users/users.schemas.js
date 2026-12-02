'use strict';

const { z } = require('zod');
const { MAX_INT32 } = require('../../config/constants');
const { intPageQuerySchema } = require('../../db/pagination');

const BCRYPT_MAX_BYTES = 72;

// bcrypt silently ignores bytes beyond 72, so longer passwords are rejected rather than truncated.
const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= BCRYPT_MAX_BYTES, `Password must be at most ${BCRYPT_MAX_BYTES} bytes`)
  .refine((value) => /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value), 'Password needs upper case, lower case and a digit');

const id = z.number().int().positive().max(MAX_INT32);

const profileFields = {
  fullName: z.string().trim().min(1).max(150),
  email: z.string().trim().toLowerCase().max(256).pipe(z.email()),
  departmentId: id,
  roleId: id,
  isActive: z.boolean().default(true),
};

const createUserBodySchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(100)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Only letters, digits, dot, underscore and hyphen are allowed'),
  password: passwordSchema,
  ...profileFields,
});

// Username is immutable; password is only changed when provided.
const updateUserBodySchema = z.object({
  password: passwordSchema.optional(),
  ...profileFields,
});

const listUsersQuerySchema = intPageQuerySchema.extend({
  departmentId: z.coerce.number().int().positive().max(MAX_INT32).optional(),
  roleId: z.coerce.number().int().positive().max(MAX_INT32).optional(),
  isActive: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),
});

module.exports = {
  passwordSchema,
  createUserBodySchema,
  updateUserBodySchema,
  listUsersQuerySchema,
};
