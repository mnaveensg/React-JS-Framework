'use strict';

const { MAINTENANCE_INTERVAL_MS, PURGE_BATCH_SIZE } = require('../config/constants');
const { logger } = require('../logging/logger');
const { purgeExpiredRefreshTokens } = require('../modules/auth/auth.repository');
const { purgeNotificationsOlderThan } = require('../modules/notifications/notifications.repository');

const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRED_TOKEN_GRACE_DAYS = 1; // keep expired rows briefly so late replays are still recognised
const NOTIFICATION_RETENTION_DAYS = 90;

const purgeInBatches = async (label, purgeBatch) => {
  let total = 0;
  for (;;) {
    const deleted = await purgeBatch();
    total += deleted;
    if (deleted < PURGE_BATCH_SIZE) break; // batches keep transaction log and lock footprint small
  }
  if (total > 0) logger.info('maintenance.purged', { label, rows: total });
};

const runMaintenance = async () => {
  try {
    await purgeInBatches('refresh_tokens', () =>
      purgeExpiredRefreshTokens(new Date(Date.now() - EXPIRED_TOKEN_GRACE_DAYS * DAY_MS), PURGE_BATCH_SIZE),
    );
    await purgeInBatches('notifications', () =>
      purgeNotificationsOlderThan(new Date(Date.now() - NOTIFICATION_RETENTION_DAYS * DAY_MS), PURGE_BATCH_SIZE),
    );
  } catch (error) {
    logger.error('maintenance.failed', { error });
  }
};

/** Starts the periodic clean-up. Returns a stop function for graceful shutdown. */
const startMaintenance = () => {
  const timer = setInterval(() => void runMaintenance(), MAINTENANCE_INTERVAL_MS);
  timer.unref(); // never keeps the process alive on its own
  void runMaintenance();
  return () => clearInterval(timer);
};

module.exports = {
  startMaintenance,
};
