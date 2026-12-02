'use strict';

const sql = require('mssql');
const { env } = require('../config/env');
const { logger } = require('../logging/logger');
const { AppError, ERROR_CODES } = require('../utils/AppError');

/** Explicit SQL types keep index seeks (no implicit conversions) and make parameter intent obvious. */
const p = {
  int: (value) => ({ type: sql.Int, value }),
  bigint: (value) => ({ type: sql.BigInt, value }),
  bit: (value) => ({ type: sql.Bit, value }),
  text: (value, length) => ({ type: sql.NVarChar(length), value }),
  textMax: (value) => ({ type: sql.NVarChar(sql.MAX), value }),
  char: (value, length) => ({ type: sql.Char(length), value }),
  guid: (value) => ({ type: sql.UniqueIdentifier, value }),
  dateTime: (value) => ({ type: sql.DateTime2(3), value }),
};

let poolPromise = null;

const getPool = () => {
  if (!env.DB_ENABLED) {
    return Promise.reject(new AppError(503, ERROR_CODES.databaseDisabled, 'The database is switched off (DB_ENABLED=false)'));
  }
  if (!poolPromise) {
    const pool = new sql.ConnectionPool({
      server: env.DB_SERVER,
      port: env.DB_PORT,
      database: env.DB_NAME,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      requestTimeout: env.DB_REQUEST_TIMEOUT_MS,
      connectionTimeout: 15_000,
      pool: { max: env.DB_POOL_MAX, min: 0, idleTimeoutMillis: 30_000 },
      options: { encrypt: env.DB_ENCRYPT, trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE },
    });
    pool.on('error', (error) => logger.error('db.pool_error', { error }));
    poolPromise = pool.connect().catch((error) => {
      poolPromise = null; // allow a later retry instead of caching the failure
      throw error;
    });
  }
  return poolPromise;
};

const closePool = async () => {
  if (poolPromise) {
    const pool = await poolPromise;
    poolPromise = null;
    await pool.close();
  }
};

const createRequest = async (params, tx) => {
  const request = tx ? new sql.Request(tx) : (await getPool()).request();
  for (const [name, { type, value }] of Object.entries(params)) {
    request.input(name, type, value);
  }
  return request;
};

const timed = async (text, work) => {
  const startedAt = Date.now();
  try {
    return await work();
  } finally {
    const durationMs = Date.now() - startedAt;
    if (durationMs >= env.DB_SLOW_QUERY_MS) {
      // Only the statement text is logged, never parameter values (may contain PII).
      logger.warn('db.slow_query', { durationMs, sql: text.replace(/\s+/g, ' ').trim().slice(0, 200) });
    }
  }
};

/** Runs a parameterised SELECT (or any statement returning rows). Pass `tx` to join a transaction. */
const query = async (text, params = {}, tx) =>
  timed(text, async () => {
    const request = await createRequest(params, tx);
    const result = await request.query(text);
    return result.recordset ?? [];
  });

/** Runs a parameterised statement and returns the number of affected rows. */
const execute = async (text, params = {}, tx) =>
  timed(text, async () => {
    const request = await createRequest(params, tx);
    const result = await request.query(text);
    return result.rowsAffected.reduce((total, count) => total + count, 0);
  });

const commitHooks = new WeakMap();

/** Registers a side effect (cache invalidation, file audit line) that must only run if the transaction commits. */
const onCommit = (tx, hook) => {
  const hooks = commitHooks.get(tx) ?? [];
  hooks.push(hook);
  commitHooks.set(tx, hooks);
};

const withTransaction = async (work) => {
  if (!env.DB_ENABLED) {
    const memoryTx = {};
    try {
      const result = await work(memoryTx);
      for (const hook of commitHooks.get(memoryTx) ?? []) {
        try {
          await hook();
        } catch (error) {
          logger.error('memory.commit_hook_failed', { error });
        }
      }
      return result;
    } finally {
      commitHooks.delete(memoryTx);
    }
  }

  const tx = new sql.Transaction(await getPool());
  await tx.begin();
  try {
    const result = await work(tx);
    await tx.commit();
    for (const hook of commitHooks.get(tx) ?? []) {
      try {
        await hook();
      } catch (error) {
        logger.error('db.commit_hook_failed', { error });
      }
    }
    return result;
  } catch (error) {
    try {
      await tx.rollback();
    } catch (rollbackError) {
      logger.warn('db.rollback_failed', { error: rollbackError });
    }
    throw error;
  } finally {
    commitHooks.delete(tx);
  }
};

module.exports = {
  p,
  getPool,
  closePool,
  query,
  execute,
  onCommit,
  withTransaction,
};
