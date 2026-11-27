import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { AuthContext } from './authContext';
import {
  AUTH_EXPIRED_EVENT,
  clearLegacyAccessToken,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  storeTokens,
} from './tokenStorage';

export function AuthProvider({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => Boolean(getAccessToken() && getRefreshToken()),
  );

  const logout = useCallback(() => {
    clearTokens();
    setIsAuthenticated(false);
  }, []);

  useEffect(() => {
    clearLegacyAccessToken();
    window.addEventListener(AUTH_EXPIRED_EVENT, logout);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, logout);
  }, [logout]);

  const login = useCallback(async ({ username, password }) => {
    const response = await api.post(
      '/token/',
      { username, password },
      { skipAuth: true, skipAuthRefresh: true },
    );
    storeTokens(response.data);
    setIsAuthenticated(true);
  }, []);

  const value = useMemo(
    () => ({ isAuthenticated, login, logout }),
    [isAuthenticated, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
