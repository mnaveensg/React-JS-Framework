'use strict';

const Redis = require('ioredis');
const { env } = require('../config/env');
const { logger } = require('../logging/logger');

const memoryStore = new Map();

const pruneExpiredMemoryKey = (key, now = Date.now()) => {
  const entry = memoryStore.get(key);
  if (entry && entry.expiresAt !== null && entry.expiresAt <= now) {
    memoryStore.delete(key);
  }
};

class MemoryRedis {
  constructor() {
    this.status = 'ready';
  }

  async ping() {
    return 'PONG';
  }

  async get(key) {
    pruneExpiredMemoryKey(key);
    return memoryStore.get(key)?.value ?? null;
  }

  async set(key, value, ...args) {
    let ttlSeconds = null;
    for (let index = 0; index < args.length; index += 1) {
      if (typeof args[index] === 'string' && String(args[index]).toUpperCase() === 'EX') ttlSeconds = Number(args[index + 1]);
    }
    const text = String(value);
    memoryStore.set(key, { value: text, expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null });
    return 'OK';
  }

  async del(...keys) {
    let deleted = 0;
    for (const key of keys) {
      if (memoryStore.has(key)) {
        memoryStore.delete(key);
        deleted += 1;
      }
    }
    return deleted;
  }

  async exists(...keys) {
    let existing = 0;
    for (const key of keys) {
      pruneExpiredMemoryKey(key);
      if (memoryStore.has(key)) existing += 1;
    }
    return existing;
  }

  async ttl(key) {
    pruneExpiredMemoryKey(key);
    const entry = memoryStore.get(key);
    if (!entry) return -2;
    if (entry.expiresAt === null) return -1;
    return Math.max(0, Math.ceil((entry.expiresAt - Date.now()) / 1000));
  }

  async expire(key, seconds) {
    pruneExpiredMemoryKey(key);
    const entry = memoryStore.get(key);
    if (!entry) return 0;
    entry.expiresAt = Date.now() + Number(seconds) * 1000;
    return 1;
  }

  async incr(key) {
    pruneExpiredMemoryKey(key);
    const oldValue = Number(memoryStore.get(key)?.value ?? 0);
    const nextValue = oldValue + 1;
    const entry = memoryStore.get(key);
    memoryStore.set(key, { value: String(nextValue), expiresAt: entry?.expiresAt ?? null });
    return nextValue;
  }

  async quit() {
    this.status = 'end';
    return 'OK';
  }
}

let redis;

if (env.REDIS_ENABLED) {
  redis = new Redis(env.REDIS_URL, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    retryStrategy: (attempt) => Math.min(attempt * 200, 5000),
  });
  redis.on('error', (error) => logger.error('redis.error', { error }));
  redis.on('ready', () => logger.info('redis.ready'));
} else {
  redis = new MemoryRedis();
  logger.warn('redis.disabled', {
    mode: 'memory',
    note: 'development-only fallback; session security markers are not shared across processes',
  });
}

const connectRedis = async () => {
  if (!env.REDIS_ENABLED) return;
  await redis.connect();
};

const disconnectRedis = async () => {
  if (redis.status !== 'end') {
    await redis.quit();
  }
};

const cacheKeys = {
  authUser: (userId) => `authz:user:${userId}`,
  roleAccess: (roleId) => `authz:role:${roleId}`,
  revokedSession: (sessionId) => `session:revoked:${sessionId}`,
  loginFailures: (username, ip) => `login:failures:${username.toLowerCase()}:${ip}`,
  loginLock: (username, ip) => `login:lock:${username.toLowerCase()}:${ip}`,
  overviewSummary: () => 'overview:summary',
};

const cacheGetJson = async (key) => {
  try {
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    logger.warn('cache.read_failed', { key, error });
    return null;
  }
};

const cacheSetJson = async (key, value, ttlSeconds) => {
  try {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
  } catch (error) {
    logger.warn('cache.write_failed', { key, error });
  }
};

const cacheDelete = async (...keys) => {
  try {
    await redis.del(...keys);
  } catch (error) {
    logger.error('cache.invalidate_failed', { keys, error });
  }
};

module.exports = {
  redis,
  isRedisEnabled: () => env.REDIS_ENABLED,
  connectRedis,
  disconnectRedis,
  cacheKeys,
  cacheGetJson,
  cacheSetJson,
  cacheDelete,
};
