import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { AuthContext } from './authContext';
import {
  AUTH_EXPIRED_EVENT,
  PASSWORD_CHANGE_REQUIRED_EVENT,
  accessTokenDashboardRole,
  accessTokenRequiresPasswordChange,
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
  const [mustChangePassword, setMustChangePassword] = useState(
    () => accessTokenRequiresPasswordChange(),
  );
  const [dashboardRole, setDashboardRole] = useState(() => accessTokenDashboardRole());
  const [roleLoading, setRoleLoading] = useState(
    () => Boolean(getAccessToken() && getRefreshToken() && !accessTokenDashboardRole()),
  );

  const logout = useCallback(() => {
    clearTokens();
    setIsAuthenticated(false);
    setMustChangePassword(false);
    setDashboardRole(null);
    setRoleLoading(false);
  }, []);

  const requirePasswordChange = useCallback(() => setMustChangePassword(true), []);

  const loadDashboardRole = useCallback(async ({ showLoading = true } = {}) => {
    if (showLoading) setRoleLoading(true);
    try {
      const response = await api.get('/auth/me/');
      setDashboardRole(response.data.role);
    } catch {
      setDashboardRole('unassigned');
    } finally {
      setRoleLoading(false);
    }
  }, []);

  useEffect(() => {
    clearLegacyAccessToken();
    window.addEventListener(AUTH_EXPIRED_EVENT, logout);
    window.addEventListener(PASSWORD_CHANGE_REQUIRED_EVENT, requirePasswordChange);
    return () => {
      window.removeEventListener(AUTH_EXPIRED_EVENT, logout);
      window.removeEventListener(PASSWORD_CHANGE_REQUIRED_EVENT, requirePasswordChange);
    };
  }, [logout, requirePasswordChange]);

  useEffect(() => {
    if (isAuthenticated && !dashboardRole && !mustChangePassword) {
      void Promise.resolve().then(() => loadDashboardRole({ showLoading: false }));
    }
  }, [isAuthenticated, dashboardRole, mustChangePassword, loadDashboardRole]);

  const login = useCallback(async ({ username, password }) => {
    const response = await api.post(
      '/token/',
      { username, password },
      { skipAuth: true, skipAuthRefresh: true },
    );
    storeTokens(response.data);
    setIsAuthenticated(true);
    setMustChangePassword(accessTokenRequiresPasswordChange(response.data.access));
    const role = accessTokenDashboardRole(response.data.access);
    setDashboardRole(role);
    setRoleLoading(!role);
  }, []);

  const changePassword = useCallback(async (payload) => {
    const response = await api.post('/auth/change-password/', payload, { skipAuthRefresh: true });
    storeTokens(response.data);
    setIsAuthenticated(true);
    setMustChangePassword(false);
    const role = accessTokenDashboardRole(response.data.access);
    setDashboardRole(role);
    setRoleLoading(!role);
  }, []);

  const value = useMemo(
    () => ({ isAuthenticated, mustChangePassword, dashboardRole, roleLoading, login, changePassword, logout }),
    [isAuthenticated, mustChangePassword, dashboardRole, roleLoading, login, changePassword, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
