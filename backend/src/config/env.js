'use strict';

const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({ path: ['.env', '.env.dev'], quiet: true });

const envBoolean = (defaultValue) =>
  z
    .enum(['true', 'false'])
    .default(defaultValue ? 'true' : 'false')
    .transform((value) => value === 'true');
const positiveInt = (defaultValue) => z.coerce.number().int().positive().default(defaultValue);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: positiveInt(4000),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:5173')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),

    LOG_DIR: z.string().default('logs'),
    LOG_LEVEL: z.enum(['error', 'warn', 'info', 'http', 'debug']).default('info'),
    LOG_RETENTION_DAYS: positiveInt(30),

    DB_ENABLED: envBoolean(true),
    DB_SERVER: z.string().default(''),
    DB_PORT: positiveInt(1433),
    DB_NAME: z.string().default(''),
    DB_USER: z.string().default(''),
    DB_PASSWORD: z.string().default(''),
    DB_ENCRYPT: envBoolean(true),
    DB_TRUST_SERVER_CERTIFICATE: envBoolean(false),
    DB_POOL_MAX: positiveInt(20),
    DB_REQUEST_TIMEOUT_MS: positiveInt(30_000),
    DB_SLOW_QUERY_MS: positiveInt(500),

    REDIS_ENABLED: envBoolean(false),
    REDIS_URL: z.string().min(1).default('redis://localhost:6379'),

    JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'must be at least 32 characters'),
    JWT_ISSUER: z.string().default('access-control-api'),
    JWT_AUDIENCE: z.string().default('access-control-app'),
    ACCESS_TOKEN_TTL_SECONDS: positiveInt(86400),
    ACCESS_TOKEN_REFRESH_HINT_SECONDS: positiveInt(3600),
    REFRESH_TOKEN_TTL_DAYS: positiveInt(3),
    SESSION_MAX_DAYS: positiveInt(7),
    REFRESH_REUSE_GRACE_SECONDS: positiveInt(10),
    RETURN_REFRESH_TOKEN_IN_BODY: envBoolean(false),

    COOKIE_SECURE: envBoolean(false),
    COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).default('strict'),
    COOKIE_DOMAIN: z.string().optional(),

    BCRYPT_COST: z.coerce.number().int().min(10).max(15).default(12),
    LOGIN_MAX_ATTEMPTS: positiveInt(5),
    LOGIN_LOCKOUT_SECONDS: positiveInt(900),
    RATE_LIMIT_GLOBAL_PER_MINUTE: positiveInt(600),
    RATE_LIMIT_AUTH_PER_15_MIN: positiveInt(60),

    MIGRATIONS_DIR: z.string().default('../database/migrations'),
    // Second factor at sign-in; only applies when DB_ENABLED=true. 'privileged' = roles with write access to users, roles or screen access.
    MFA_ENFORCEMENT: z.enum(['off', 'all', 'privileged']).default('all'),
    // Google OAuth client ID (Web application) used to verify the Google ID token.
    GOOGLE_CLIENT_ID: z.string().optional(),
    // Require the Google account email to equal the user's registered email when enrolling.
    MFA_REQUIRE_EMAIL_MATCH: envBoolean(true),
    SEED_ADMIN_USERNAME: z.string().min(3).optional(),
    SEED_ADMIN_PASSWORD: z.string().min(10).optional(),
    SEED_ADMIN_EMAIL: z.string().optional(),
  })
  .refine((env) => env.REFRESH_TOKEN_TTL_DAYS <= env.SESSION_MAX_DAYS, {
    path: ['SESSION_MAX_DAYS'],
    message: 'must be >= REFRESH_TOKEN_TTL_DAYS',
  })
  .refine((env) => env.JWT_ACCESS_SECRET !== env.JWT_REFRESH_SECRET, {
    path: ['JWT_REFRESH_SECRET'],
    message: 'must differ from JWT_ACCESS_SECRET',
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.COOKIE_SECURE, { path: ['COOKIE_SECURE'], message: 'must be true in production' })
  .refine((env) => env.NODE_ENV !== 'production' || env.REDIS_ENABLED, { path: ['REDIS_ENABLED'], message: 'must be true in production' })
  .refine((env) => env.NODE_ENV !== 'production' || env.DB_ENABLED, { path: ['DB_ENABLED'], message: 'must be true in production' })
  .refine((env) => !env.DB_ENABLED || (env.DB_SERVER && env.DB_NAME && env.DB_USER && env.DB_PASSWORD), {
    path: ['DB_ENABLED'],
    message: 'DB_SERVER, DB_NAME, DB_USER and DB_PASSWORD are required unless DB_ENABLED=false',
  })
  .refine((env) => !env.DB_ENABLED || env.MFA_ENFORCEMENT === 'off' || env.GOOGLE_CLIENT_ID, {
    path: ['GOOGLE_CLIENT_ID'],
    message: 'is required unless MFA_ENFORCEMENT=off or DB_ENABLED=false',
  })
  .refine((env) => env.COOKIE_SAME_SITE !== 'none' || env.COOKIE_SECURE, {
    path: ['COOKIE_SAME_SITE'],
    message: 'SameSite=none requires COOKIE_SECURE=true',
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`).join('\n');
  console.error(`Invalid environment configuration:\n${details}`);
  process.exit(1);
}

const env = parsed.data;

module.exports = {
  env,
};
