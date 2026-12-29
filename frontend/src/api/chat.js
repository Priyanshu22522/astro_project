import { api } from './client';

export const getUsage = () => api.get('/usage').then((res) => res.data);

export const listKundlis = () => api.get('/kundli').then((res) => res.data);

export const createKundli = (body) =>
  api.post('/kundli', body).then((res) => res.data);

export const getChatHistory = (kundliId) =>
  api.get(`/chat/${kundliId}`).then((res) => res.data);

export const sendChatMessage = (body) =>
  api.post('/chat', body, { timeout: 35000 }).then((res) => res.data);
