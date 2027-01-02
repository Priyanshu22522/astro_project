import { api } from './client';

export const getAdminOverview = (range = 'monthly') =>
  api.get('/admin/overview', { params: { range } }).then((res) => res.data);

export const getAdminAnalytics = (range = 'monthly') =>
  api.get('/admin/analytics', { params: { range } }).then((res) => res.data);

export const listAdminAuditLogs = (params) =>
  api.get('/admin/audit-logs', { params }).then((res) => ({
    logs: res.data?.logs || [],
    meta: res.meta || { page: 1, limit: 20, total: 0, totalPages: 1 },
  }));

export const listAdminUsers = (params) =>
  api.get('/admin/users', { params }).then((res) => ({
    users: res.data?.users || [],
    meta: res.meta || { page: 1, limit: 20, total: 0, totalPages: 1 },
  }));

export const getAdminUserDetail = (id) =>
  api.get(`/admin/users/${id}`).then((res) => res.data);

export const updateAdminUser = (id, body) =>
  api.patch(`/admin/users/${id}`, body).then((res) => res.data);

export const listAdminPandits = (params) =>
  api.get('/admin/pandits', { params }).then((res) => ({
    pandits: res.data?.pandits || [],
    meta: res.meta || { page: 1, limit: 20, total: 0, totalPages: 1 },
  }));

export const verifyAdminPandit = (id, body) =>
  api.patch(`/admin/pandits/${id}/verify`, body).then((res) => res.data);

export const listAdminPayments = (params) =>
  api.get('/admin/payments', { params }).then((res) => ({
    payments: res.data?.payments || [],
    meta: res.meta || { page: 1, limit: 20, total: 0, totalPages: 1 },
  }));

export const listAdminSubscriptions = () =>
  api.get('/admin/subscriptions').then((res) => res.data);

export const listAdminPlans = () =>
  api.get('/admin/plans').then((res) => res.data);

export const listAdminWallets = (params) =>
  api.get('/admin/wallets', { params }).then((res) => ({
    tokensPerCoin: res.data?.tokensPerCoin || 100,
    wallets: res.data?.wallets || [],
    recentTransactions: res.data?.recentTransactions || [],
    meta: res.meta || { page: 1, limit: 20, total: 0, totalPages: 1 },
  }));

export const adjustAdminWallet = (userId, body) =>
  api.post(`/admin/wallets/${userId}/adjust`, body).then((res) => res.data);

export const listAdminConsultations = (params) =>
  api.get('/admin/consultations', { params }).then((res) => ({
    consultations: res.data?.consultations || [],
    meta: res.meta || { page: 1, limit: 20, total: 0, totalPages: 1 },
  }));

export const updateConsultationDispute = (id, body) =>
  api.patch(`/admin/consultations/${id}/dispute`, body).then((res) => res.data);
