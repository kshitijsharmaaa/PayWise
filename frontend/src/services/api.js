import axios from 'axios';

let refreshInFlight = null;

// Base Axios instance configured for Django REST Framework integration
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// Request interceptor: Attach JWT access token when available in localStorage
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('paywise_access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: Handle common auth errors (401 token expired)
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status !== 401 || !original || original._retry || String(original.url || '').includes('/token/')) {
      if (error.response?.status === 401 && !String(original?.url || '').includes('/token/')) expireSession();
      return Promise.reject(error);
    }
    const refresh = localStorage.getItem('paywise_refresh_token');
    if (!refresh) { expireSession(); return Promise.reject(error); }
    original._retry = true;
    try {
      refreshInFlight ||= axios.post(`${api.defaults.baseURL}/token/refresh/`, { refresh }, { timeout: api.defaults.timeout });
      const { data } = await refreshInFlight;
      localStorage.setItem('paywise_access_token', data.access);
      if (data.refresh) localStorage.setItem('paywise_refresh_token', data.refresh);
      original.headers = original.headers || {};
      original.headers.Authorization = `Bearer ${data.access}`;
      return api(original);
    } catch (refreshError) {
      expireSession();
      return Promise.reject(refreshError);
    } finally {
      refreshInFlight = null;
    }
  }
);

function expireSession() {
  localStorage.removeItem('paywise_access_token');
  localStorage.removeItem('paywise_refresh_token');
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('paywise:session-expired'));
}

export default api;
