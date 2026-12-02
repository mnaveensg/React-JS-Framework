'use strict';

const { env } = require('../../config/env');
const { execute, p, query } = require('../../db/database');
const { memoryPage, memoryStore, nextMemoryId } = require('../../db/memoryStore');

const SQL = {
  list: `
    SELECT TOP (@limit)
      NotificationId AS id, Type AS type, TitleKey AS titleKey, MessageKey AS messageKey,
      Params AS params, IsRead AS isRead, CreatedAt AS createdAt
    FROM dbo.Notifications
    WHERE UserId = @userId
      AND (@cursor IS NULL OR NotificationId < @cursor)
      AND (@unreadOnly = 0 OR IsRead = 0)
    ORDER BY NotificationId DESC
    OPTION (RECOMPILE)`,

  // Capped count: a badge only needs "99+", and counting an unbounded backlog would not scale.
  unreadCount: `
    SELECT COUNT(*) AS count FROM (
      SELECT TOP (100) 1 AS marker FROM dbo.Notifications WHERE UserId = @userId AND IsRead = 0
    ) AS capped`,

  markRead: `
    UPDATE dbo.Notifications SET IsRead = 1, ReadAt = SYSUTCDATETIME()
    WHERE NotificationId = @id AND UserId = @userId AND IsRead = 0`,

  markAllRead: `
    UPDATE dbo.Notifications SET IsRead = 1, ReadAt = SYSUTCDATETIME()
    WHERE UserId = @userId AND IsRead = 0`,

  insertForUser: `
    INSERT INTO dbo.Notifications (UserId, Type, TitleKey, MessageKey, Params)
    VALUES (@userId, @type, @titleKey, @messageKey, @params)`,

  insertForRole: `
    INSERT INTO dbo.Notifications (UserId, Type, TitleKey, MessageKey, Params)
    SELECT UserId, @type, @titleKey, @messageKey, @params
    FROM dbo.Users
    WHERE RoleId = @roleId AND IsActive = 1 AND IsDeleted = 0`,

  purgeOld: `
    DELETE TOP (@batch) FROM dbo.Notifications WHERE CreatedAt < @olderThan`,
};

const messageParams = (message) => ({
  type: p.text(message.type, 20),
  titleKey: p.text(message.titleKey, 100),
  messageKey: p.text(message.messageKey, 100),
  params: p.text(message.params ? JSON.stringify(message.params) : null, 1000),
});

const listNotifications = (input) => {
  if (!env.DB_ENABLED) {
    const rows = memoryStore.notifications
      .filter((item) => item.userId === input.userId && (!input.unreadOnly || !item.isRead))
      .sort((a, b) => Number(b.id) - Number(a.id));
    return Promise.resolve(memoryPage(rows, input));
  }
  return query(SQL.list, {
    userId: p.int(input.userId),
    cursor: p.bigint(input.cursor ?? null),
    limit: p.int(input.limit + 1),
    unreadOnly: p.bit(input.unreadOnly),
  });
};

const countUnread = async (userId) => {
  if (!env.DB_ENABLED) return Math.min(memoryStore.notifications.filter((item) => item.userId === userId && !item.isRead).length, 100);
  const rows = await query(SQL.unreadCount, { userId: p.int(userId) });
  return rows[0]?.count ?? 0;
};

const markNotificationRead = async (userId, id) => {
  if (!env.DB_ENABLED) {
    const item = memoryStore.notifications.find((notification) => notification.userId === userId && notification.id === id);
    if (!item || item.isRead) return 0;
    item.isRead = true;
    return 1;
  }
  return execute(SQL.markRead, { id: p.bigint(id), userId: p.int(userId) });
};

const markAllNotificationsRead = async (userId) => {
  if (!env.DB_ENABLED) {
    let count = 0;
    for (const item of memoryStore.notifications) {
      if (item.userId === userId && !item.isRead) {
        item.isRead = true;
        count += 1;
      }
    }
    return count;
  }
  return execute(SQL.markAllRead, { userId: p.int(userId) });
};

const notifyUser = async (userId, message, tx) => {
  if (!env.DB_ENABLED) {
    memoryStore.notifications.push({
      id: nextMemoryId('notification'),
      userId,
      type: message.type,
      titleKey: message.titleKey,
      messageKey: message.messageKey,
      params: message.params ? JSON.stringify(message.params) : null,
      isRead: false,
      createdAt: new Date(),
    });
    return 1;
  }
  return execute(SQL.insertForUser, { userId: p.int(userId), ...messageParams(message) }, tx);
};

const notifyRole = async (roleId, message, tx) => {
  if (!env.DB_ENABLED) {
    let count = 0;
    for (const user of memoryStore.users.filter((item) => !item.isDeleted && item.isActive && item.roleId === roleId)) {
      await notifyUser(user.id, message, tx);
      count += 1;
    }
    return count;
  }
  return execute(SQL.insertForRole, { roleId: p.int(roleId), ...messageParams(message) }, tx);
};

const purgeNotificationsOlderThan = async (olderThan, batch) => {
  if (!env.DB_ENABLED) {
    const countBefore = memoryStore.notifications.length;
    memoryStore.notifications = memoryStore.notifications.filter((item) => item.createdAt >= olderThan).slice(-batch);
    return countBefore - memoryStore.notifications.length;
  }
  return execute(SQL.purgeOld, { olderThan: p.dateTime(olderThan), batch: p.int(batch) });
};

module.exports = {
  listNotifications,
  countUnread,
  markNotificationRead,
  markAllNotificationsRead,
  notifyUser,
  notifyRole,
  purgeNotificationsOlderThan,
};
