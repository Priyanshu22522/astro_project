import { api } from './client';

export const register = (body) => api.post('/auth/register', body).then((res) => res.data);
export const login = (body) => api.post('/auth/login', body).then((res) => res.data);
export const adminLogin = (body) => api.post('/auth/admin/login', body).then((res) => res.data);
export const requestOtp = (body) => api.post('/auth/otp/request', body).then((res) => res.data);
export const verifyOtp = (body) => api.post('/auth/otp/verify', body).then((res) => res.data);
export const logout = (body = {}) => api.post('/auth/logout', body).then((res) => res.data);
export const changePassword = (body) =>
  api.post('/auth/change-password', body).then((res) => res.data);
