import api, { clearSession } from './api';

export const authService = {
  async login(username, password) {
    const response = await api.post('/token/', {
      username,
      password,
    });

    const { access, refresh } = response.data;

    clearSession();
    localStorage.setItem('paywise_access_token', access);

    if (refresh) {
      localStorage.setItem('paywise_refresh_token', refresh);
    }

    return response.data;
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
