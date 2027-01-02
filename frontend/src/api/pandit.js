import { api } from './client';

export const registerPandit = (body) =>
  api.post('/auth/pandit/register', body).then((res) => res.data);

export const listPandits = (params) =>
  api.get('/pandits', { params }).then((res) => res.data);

export const getPanditReviews = (id) =>
  api.get(`/pandits/${id}/reviews`).then((res) => res.data);

export const submitConsultationReview = (id, body) =>
  api.post(`/consultations/${id}/review`, body).then((res) => res.data);

export const getPanditDashboard = () =>
  api.get('/pandit/dashboard').then((res) => res.data);

export const getPanditProfile = () =>
  api.get('/pandit/profile').then((res) => res.data);

export const updatePanditProfile = (body) =>
  api.patch('/pandit/profile', body).then((res) => res.data);

export const listPanditConsultations = () =>
  api.get('/pandit/consultations').then((res) => res.data);

export const updateConsultationStatus = (id, body) =>
  api.patch(`/pandit/consultations/${id}/status`, body).then((res) => res.data);

export const getPanditEarnings = () =>
  api.get('/pandit/earnings').then((res) => res.data);

export const requestWithdrawal = (body) =>
  api.post('/pandit/withdrawals', body).then((res) => res.data);

export const createCustomerConsultation = (body) =>
  api.post('/consultations', body).then((res) => res.data);

export const listMyConsultations = () =>
  api.get('/consultations/me').then((res) => res.data);
