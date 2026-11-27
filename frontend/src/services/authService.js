import api, { clearSession } from './api';

function saveSession({ access, refresh }) {
  clearSession();
  localStorage.setItem('paywise_access_token', access);
  if (refresh) localStorage.setItem('paywise_refresh_token', refresh);
}

export function requiresPasswordChange() {
  try {
    const token = localStorage.getItem('paywise_access_token');
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).must_change_password === true;
  } catch {
    return false;
  }
}

export const authService = {
  async login(username, password) {
    const response = await api.post('/token/', {
      username,
      password,
    });

    saveSession(response.data);
    return response.data;
  },

  async changePassword(form) {
    const response = await api.post('/auth/change-password/', form);
    saveSession(response.data);
  },

  async requestPasswordReset(email) {
    const response = await api.post('/password-reset/', { email });
    return response.data;
  },

  async confirmPasswordReset({ uid, token, newPassword, confirmPassword }) {
    const response = await api.post('/password-reset/confirm/', {
      uid,
      token,
      new_password: newPassword,
      confirm_password: confirmPassword,
    });
    return response.data;
  },

  logout: clearSession,
};
