'use strict';

const { z } = require('zod');
const { bigintPageQuerySchema, toPage } = require('../../db/pagination');
const { controllerHandler } = require('../../controllers/controllerHandler');
const { getAuth } = require('../../middleware/requireAccess');
const { sendNoContent, sendSuccess } = require('../../utils/response');
const { countUnread, listNotifications, markAllNotificationsRead, markNotificationRead } = require('./notifications.repository');

const listQuerySchema = bigintPageQuerySchema.omit({ search: true }).extend({
  unreadOnly: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

const notificationIdSchema = z.object({ id: z.string().regex(/^\d{1,18}$/) });

const toResponse = (row) => ({
  ...row,
  params: row.params ? JSON.parse(row.params) : null,
});

// Notifications are personal: every query is scoped to the authenticated user, no screen permission needed.
const listMyNotifications = controllerHandler('notifications.list', async (req, res) => {
  const filters = listQuerySchema.parse(req.query);
  const page = toPage(await listNotifications({ ...filters, userId: getAuth(req).user.id }), filters.limit);
  sendSuccess(res, page.items.map(toResponse), { meta: { nextCursor: page.nextCursor } });
});

const getUnreadCount = controllerHandler('notifications.unread_count', async (req, res) => {
  sendSuccess(res, { count: await countUnread(getAuth(req).user.id) });
});

const markAllNotificationsAsRead = controllerHandler('notifications.mark_all_read', async (req, res) => {
  await markAllNotificationsRead(getAuth(req).user.id);
  sendNoContent(res);
});

const markNotificationAsRead = controllerHandler('notifications.mark_read', async (req, res) => {
  const { id } = notificationIdSchema.parse(req.params);
  await markNotificationRead(getAuth(req).user.id, id); // idempotent: already-read is not an error
  sendNoContent(res);
});

module.exports = {
  listMyNotifications,
  getUnreadCount,
  markAllNotificationsAsRead,
  markNotificationAsRead,
};
