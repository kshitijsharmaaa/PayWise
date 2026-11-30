export function validateLoginFields(username, password) {
  const errors = {};
  if (!username.trim()) errors.username = 'Username or email is required.';
  if (!password) errors.password = 'Password is required.';
  return errors;
}

export function prepareLoginCredentials(username, password) {
  return { username: username.trim(), password };
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function getLoginFailureMessage(error) {
  const status = error?.response?.status;
  if (status === 401 || (status >= 400 && status < 500 && status !== 429)) {
    return 'Invalid username/email or password.';
  }
  if (status === 429) return 'Too many sign-in attempts. Please wait a moment and try again.';
  return 'Unable to connect to the sign-in service. Check your connection and try again.';
}

export function getRequestFailureMessage(error) {
  if (!error?.response || error.response.status >= 500) {
    return 'Unable to reach the server. Check your connection and try again.';
  }
  return 'We could not process that request. Please try again.';
}
