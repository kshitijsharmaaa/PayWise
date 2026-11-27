import axios from 'axios';

// Base Axios instance configured for Django REST Framework integration
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

const accessKey = 'paywise_access_token';
const refreshKey = 'paywise_refresh_token';
const publicEndpoints = new Set(['/token/', '/token/refresh/', '/password-reset/', '/password-reset/confirm/']);
let pendingRefresh;

export const passwordChangeRequiredEvent = 'paywise-password-change-required';
export const sessionExpiredEvent = 'paywise-session-expired';

export function clearSession() {
  localStorage.removeItem(accessKey);
  localStorage.removeItem(refreshKey);
}

api.interceptors.request.use((config) => {
  if (!publicEndpoints.has(config.url)) {
    config.sessionRefreshToken = localStorage.getItem(refreshKey);
    const token = localStorage.getItem(accessKey);
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(undefined, async (error) => {
  const config = error.config;
  if (error.response?.status === 403 && error.response.data?.code === 'password_change_required') {
    window.dispatchEvent(new Event(passwordChangeRequiredEvent));
  }
  if (error.response?.status !== 401 || !config || publicEndpoints.has(config.url)) throw error;

  const refresh = localStorage.getItem(refreshKey);
  const access = localStorage.getItem(accessKey);
  if (!access || config.sessionRefreshToken !== refresh) throw error;

  try {
    if (config.sessionRetried || !refresh) throw error;
    config.sessionRetried = true;
    if (config.headers.Authorization === `Bearer ${access}`) {
      if (pendingRefresh?.token !== refresh) {
        const request = api.post('/token/refresh/', { refresh }).then(({ data }) => {
          if (localStorage.getItem(refreshKey) !== refresh) throw error;
          localStorage.setItem(accessKey, data.access);
        });
        const flight = { token: refresh, request };
        pendingRefresh = flight;
        const finish = () => { if (pendingRefresh === flight) pendingRefresh = undefined; };
        request.then(finish, finish);
      }
      await pendingRefresh.request;
    }
  } catch (refreshError) {
    if (refreshError.response?.status === 401 && localStorage.getItem(refreshKey) === refresh
        && localStorage.getItem(accessKey) === access) {
      clearSession();
      window.dispatchEvent(new Event(sessionExpiredEvent));
    }
    throw refreshError;
  }

  if (localStorage.getItem(refreshKey) !== refresh) throw error;
  return api(config);
});

export default api;
