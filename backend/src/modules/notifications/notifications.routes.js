'use strict';

const { Router } = require('express');
const { getUnreadCount, listMyNotifications, markAllNotificationsAsRead, markNotificationAsRead } = require('./notifications.controller');

const notificationsRouter = Router();

notificationsRouter.get('/', listMyNotifications);
notificationsRouter.get('/unread-count', getUnreadCount);
notificationsRouter.post('/read-all', markAllNotificationsAsRead);
notificationsRouter.patch('/:id/read', markNotificationAsRead);

module.exports = {
  notificationsRouter,
};
