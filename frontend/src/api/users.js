import { api } from './client';

export const getMe = () => api.get('/me').then((res) => res.data);
export const updateMe = (body) => api.patch('/me', body).then((res) => res.data);
export const verifyMyEmail = (body = {}) =>
  api.post('/me/email/verify', body).then((res) => res.data);

export const getBirthProfile = () => api.get('/me/birth-profile').then((res) => res.data);
export const saveBirthProfile = (body) =>
  api.put('/me/birth-profile', body).then((res) => res.data);

export const listAddresses = () => api.get('/me/addresses').then((res) => res.data);
export const createAddress = (body) => api.post('/me/addresses', body).then((res) => res.data);
export const updateAddress = (id, body) =>
  api.patch(`/me/addresses/${id}`, body).then((res) => res.data);
export const deleteAddress = (id) => api.delete(`/me/addresses/${id}`).then((res) => res.data);

export const getDashboard = () => api.get('/me/dashboard').then((res) => res.data);
