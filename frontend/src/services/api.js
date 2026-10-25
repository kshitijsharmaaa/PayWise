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
  (error) => {
    if (error.response && error.response.status === 401) {
      // Clear token and handle session expiration when backend auth is active
      console.warn('[PayWise API] Unauthorized access or expired token.');
    }
    return Promise.reject(error);
  }
);

export default api;
