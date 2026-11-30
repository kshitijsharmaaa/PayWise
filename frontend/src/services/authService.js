import api from './api';

export const authService = {
  async login(usernameOrEmail, password) {
    const response = await api.post('/token/', {
      username_or_email: usernameOrEmail,
      password,
    });

    const { access, refresh } = response.data;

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

  async logout() {
    const refresh = localStorage.getItem('paywise_refresh_token');
    try {
      if (refresh) await api.post('/token/logout/', { refresh });
    } finally {
    localStorage.removeItem('paywise_access_token');
    localStorage.removeItem('paywise_refresh_token');
    }
  },
};
