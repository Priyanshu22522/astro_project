import axios from 'axios';

const BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD
    ? 'https://nakshatra-aura-api.onrender.com/api/v1'
    : 'http://localhost:5000/api/v1');

let accessToken = null;
let refreshPromise = null;
let onAuthCleared = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function registerAuthClearedHandler(handler) {
  onAuthCleared = handler;
}

export const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

function normalizeError(err) {
  const status = err.response?.status;
  const apiError = err.response?.data?.error;
  return {
    status,
    code: apiError?.code || (err.code === 'ECONNABORTED' ? 'TIMEOUT' : 'NETWORK_ERROR'),
    message:
      apiError?.message ||
      (status === 0 || !err.response
        ? 'Could not reach the server. Make sure the backend is running.'
        : 'Something went wrong. Please try again.'),
    details: apiError?.details || null,
  };
}

api.interceptors.request.use((config) => {
  if (accessToken && !config.skipAuth) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

async function performTokenRefresh() {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(
        `${BASE_URL}/auth/refresh`,
        {},
        {
          withCredentials: true,
          headers: { 'Content-Type': 'application/json' },
          timeout: 15000,
        }
      )
      .then((res) => {
        const data = res.data?.data;
        if (!data?.accessToken) {
          throw new Error('No access token returned');
        }
        setAccessToken(data.accessToken);
        return data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function silentRefreshSession() {
  try {
    return await performTokenRefresh();
  } catch {
    setAccessToken(null);
    return null;
  }
}

api.interceptors.response.use(
  (res) => res.data,
  async (err) => {
    const originalRequest = err.config || {};
    const status = err.response?.status;
    const code = err.response?.data?.error?.code;
    const url = originalRequest.url || '';

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/otp/') ||
      url.includes('/auth/refresh');

    if (
      status === 401 &&
      !originalRequest._retry &&
      !isAuthEndpoint &&
      (code === 'TOKEN_EXPIRED' || code === 'INVALID_TOKEN' || Boolean(accessToken))
    ) {
      originalRequest._retry = true;
      try {
        const refreshed = await performTokenRefresh();
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        return api(originalRequest);
      } catch (refreshErr) {
        setAccessToken(null);
        if (onAuthCleared) onAuthCleared();
        return Promise.reject(normalizeError(refreshErr));
      }
    }

    return Promise.reject(normalizeError(err));
  }
);

export async function checkBackendHealth() {
  const healthUrl = BASE_URL.replace(/\/api\/v1\/?$/, '');
  const [health, ready] = await Promise.all([
    axios.get(`${healthUrl}/health`, { timeout: 6000 }),
    axios.get(`${healthUrl}/ready`, { timeout: 6000 }),
  ]);
  return {
    health: health.data?.data,
    ready: ready.data?.data,
  };
}
