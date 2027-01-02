import { api } from './client';

export const listNotifications = (limit = 30) =>
  api.get('/notifications', { params: { limit } }).then((res) => res.data);

export const markNotificationRead = (id) =>
  api.patch(`/notifications/${id}/read`).then((res) => res.data);

export const markAllNotificationsRead = () =>
  api.patch('/notifications/read-all').then((res) => res.data);
