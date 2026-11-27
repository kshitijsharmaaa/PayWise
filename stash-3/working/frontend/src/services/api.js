import axios from 'axios';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  notifyAuthExpired,
  storeTokens,
} from '../auth/tokenStorage';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api';

const api = axios.create({
  baseURL: apiBaseUrl,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

let refreshPromise = null;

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
    const isUnauthorized = error.response?.status === 401;
    const isTokenRequest = request?.url?.includes('/token/');

    if (!isUnauthorized || !request || request.skipAuthRefresh || isTokenRequest) {
      return Promise.reject(error);
    }

    if (request._paywiseRetried) {
      clearTokens();
      notifyAuthExpired();
      return Promise.reject(error);
    }

    const refreshToken = getRefreshToken();
    if (!refreshToken) {
      clearTokens();
      notifyAuthExpired();
      return Promise.reject(error);
    }

    request._paywiseRetried = true;
    if (!refreshPromise) {
      refreshPromise = axios.post(
        `${apiBaseUrl.replace(/\/$/, '')}/token/refresh/`,
        { refresh: refreshToken },
        { timeout: 10000, headers: { 'Content-Type': 'application/json' } },
      ).then(({ data }) => {
        if (!data.access) {
          throw new Error('Token refresh did not return an access token.');
        }
        storeTokens({ access: data.access, refresh: data.refresh || refreshToken });
        return data.access;
      }).catch((refreshError) => {
        clearTokens();
        notifyAuthExpired();
        throw refreshError;
      }).finally(() => {
        refreshPromise = null;
      });
    }

    try {
      const accessToken = await refreshPromise;
      request.headers.Authorization = `Bearer ${accessToken}`;
      return api(request);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  }
);

export default api;
