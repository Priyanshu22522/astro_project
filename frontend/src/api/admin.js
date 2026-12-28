import { api } from './client';

export const listAdminUsers = (params) =>
  api.get('/admin/users', { params }).then((res) => ({
    users: res.data?.users || [],
    meta: res.meta || { page: 1, limit: 20, total: 0, totalPages: 1 },
  }));

export const updateAdminUser = (id, body) =>
  api.patch(`/admin/users/${id}`, body).then((res) => res.data);
