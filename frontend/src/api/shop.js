import { api } from './client';

export const listProducts = () => api.get('/products').then((res) => res.data);
export const getCart = () => api.get('/cart').then((res) => res.data);
export const setCartItem = (productId, quantity) =>
  api.put(`/cart/items/${productId}`, { quantity }).then((res) => res.data);
export const removeCartItem = (productId) =>
  api.delete(`/cart/items/${productId}`).then((res) => res.data);

export const getCheckoutQuote = (body) =>
  api.post('/checkout/quote', body).then((res) => res.data);
export const createOrder = (body, idempotencyKey) =>
  api
    .post('/orders', body, {
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
    })
    .then((res) => res.data);
export const verifyPayment = (body) =>
  api.post('/payments/verify', body).then((res) => res.data);

export const listOrders = () => api.get('/orders').then((res) => res.data);
export const cancelOrder = (id) =>
  api.post(`/orders/${id}/cancel`).then((res) => res.data);

export function loadRazorpayScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}
