import axios from 'axios';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  notifyAuthExpired,
  notifyPasswordChangeRequired,
  storeTokens,
} from '../auth/tokenStorage';

// Base Axios instance configured for Django REST Framework integration
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

let refreshPromise = null;

function isTokenEndpoint(url = '') {
  return /\/token(?:\/refresh)?\/?(?:\?|$)/.test(url);
}

// Session-scoped JWTs are attached only to authenticated API requests.
api.interceptors.request.use(
  (config) => {
    const token = config.skipAuth ? null : getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;
    if (error.response?.status === 403 && error.response?.data?.code === 'password_change_required') {
      notifyPasswordChangeRequired();
      return Promise.reject(error);
    }
    if (error.response?.status !== 401 || !request || request.skipAuthRefresh || isTokenEndpoint(request.url)) {
      return Promise.reject(error);
    }

    if (request._paywiseRetried) {
      clearTokens();
      notifyAuthExpired();
      return Promise.reject(error);
    }

    const refresh = getRefreshToken();
    if (!refresh) {
      clearTokens();
      notifyAuthExpired();
      return Promise.reject(error);
    }

    request._paywiseRetried = true;
    try {
      if (!refreshPromise) {
        refreshPromise = axios
          .post(`${api.defaults.baseURL}/token/refresh/`, { refresh }, { timeout: api.defaults.timeout })
          .then(({ data }) => {
            if (getRefreshToken() !== refresh) {
              throw new Error('The authentication session changed during token refresh.');
            }
            const nextRefresh = data.refresh || getRefreshToken();
            if (!data.access || !nextRefresh) {
              throw new Error('The refresh response did not include a usable access token.');
            }
            storeTokens({ access: data.access, refresh: nextRefresh });
            return data.access;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const access = await refreshPromise;
      request.headers = request.headers || {};
      request.headers.Authorization = `Bearer ${access}`;
      return api(request);
    } catch (refreshError) {
      if (getRefreshToken() === refresh) {
        clearTokens();
        notifyAuthExpired();
      }
      return Promise.reject(refreshError);
    }
  }
);

export default api;
