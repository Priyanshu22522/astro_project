import axios from 'axios';

const BASE_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD
    ? 'https://nakshatra-aura-api.onrender.com/api/v1'
    : 'http://localhost:5000/api/v1');

const REFRESH_STORAGE_KEY = 'na_refresh_fallback';
const SESSION_HINT_KEY = 'na_has_session';

let accessToken = null;
let refreshPromise = null;
let onAuthCleared = null;

function readStorage(key) {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (typeof localStorage === 'undefined') return;
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function setRefreshToken(token) {
  writeStorage(REFRESH_STORAGE_KEY, token || null);
  writeStorage(SESSION_HINT_KEY, token ? '1' : null);
}

export function getRefreshToken() {
  return readStorage(REFRESH_STORAGE_KEY);
}

export function clearStoredTokens() {
  accessToken = null;
  writeStorage(REFRESH_STORAGE_KEY, null);
  writeStorage(SESSION_HINT_KEY, null);
}

export function setAccessToken(token) {
  accessToken = token || null;
  if (token) {
    writeStorage(SESSION_HINT_KEY, '1');
  }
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
    const storedRefreshToken = getRefreshToken();
    refreshPromise = axios
      .post(
        `${BASE_URL}/auth/refresh`,
        storedRefreshToken ? { refreshToken: storedRefreshToken } : {},
        {
          withCredentials: true,
          headers: { 'Content-Type': 'application/json' },
          timeout: 25000,
        }
      )
      .then((res) => {
        const data = res.data?.data;
        if (!data?.accessToken) {
          throw new Error('No access token returned');
        }
        setAccessToken(data.accessToken);
        if (data.refreshToken) {
          setRefreshToken(data.refreshToken);
        }
        return data;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function silentRefreshSession() {
  // Skip calling /auth/refresh for first-time logged-out visitors (avoids 401 console noise)
  if (!getRefreshToken() && !readStorage(SESSION_HINT_KEY)) {
    return null;
  }
  try {
    return await performTokenRefresh();
  } catch (err) {
    const status = err?.response?.status;
    // Only clear stored session on real auth rejection, not transient Render cold-start timeouts
    if (status === 401 || status === 403) {
      clearStoredTokens();
    } else {
      setAccessToken(null);
    }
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
      url.includes('/auth/admin/login') ||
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
        const refreshStatus = refreshErr?.response?.status;
        if (refreshStatus === 401 || refreshStatus === 403) {
          clearStoredTokens();
          if (onAuthCleared) onAuthCleared();
        } else {
          setAccessToken(null);
        }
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
