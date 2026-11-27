const ACCESS_TOKEN_KEY = 'paywise_access_token';
const REFRESH_TOKEN_KEY = 'paywise_refresh_token';
export const AUTH_EXPIRED_EVENT = 'paywise:auth-expired';
export const PASSWORD_CHANGE_REQUIRED_EVENT = 'paywise:password-change-required';

function accessTokenClaims(token) {
  try {
    const payload = token?.split('.')[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const binary = window.atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='));
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export function accessTokenRequiresPasswordChange(token = getAccessToken()) {
  return accessTokenClaims(token)?.must_change_password === true;
}

export function accessTokenDashboardRole(token = getAccessToken()) {
  const role = accessTokenClaims(token)?.role;
  return ['hr', 'employee', 'unassigned'].includes(role) ? role : null;
}

function sessionStore() {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function getAccessToken() {
  return sessionStore()?.getItem(ACCESS_TOKEN_KEY) ?? null;
}

export function getRefreshToken() {
  return sessionStore()?.getItem(REFRESH_TOKEN_KEY) ?? null;
}

export function storeTokens({ access, refresh }) {
  const store = sessionStore();
  if (!store || !access || !refresh) {
    throw new Error('The authentication response did not include both JWT tokens.');
  }
  store.setItem(ACCESS_TOKEN_KEY, access);
  store.setItem(REFRESH_TOKEN_KEY, refresh);
}

export function clearLegacyAccessToken() {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    }
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
}

export function clearTokens() {
  const store = sessionStore();
  store?.removeItem(ACCESS_TOKEN_KEY);
  store?.removeItem(REFRESH_TOKEN_KEY);
  clearLegacyAccessToken();
}

export function notifyAuthExpired() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  }
}

export function notifyPasswordChangeRequired() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(PASSWORD_CHANGE_REQUIRED_EVENT));
  }
}
