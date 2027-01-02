import { api } from './client';

export const getTokenWallet = () =>
  api.get('/wallet/tokens').then((res) => res.data);

export const redeemTokens = (target) =>
  api.post('/wallet/tokens/redeem', { target }).then((res) => res.data);

export const getReferralDetails = () =>
  api.get('/referrals/me').then((res) => res.data);

export const createCreditOrder = (kind, quantity = 1) =>
  api.post('/credits/order', { kind, quantity }).then((res) => res.data);

export const verifyCreditOrder = (body) =>
  api.post('/credits/verify', body).then((res) => res.data);

export const getCreditHistory = () =>
  api.get('/credits/history').then((res) => res.data);
