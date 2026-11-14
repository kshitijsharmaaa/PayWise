import { useState } from 'react';
import { authService } from '../services/authService';
import { getRequestFailureMessage } from '../services/authValidation';
import '../login.css';

const resetParams = new URLSearchParams(window.location.search);

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const uid = resetParams.get('uid') ?? '';
  const token = resetParams.get('token') ?? '';

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!password) nextErrors.password = 'New password is required.';
    if (!confirmation) nextErrors.confirmation = 'Please confirm your new password.';
    else if (password !== confirmation) nextErrors.confirmation = 'The passwords do not match.';
    setErrors(nextErrors);
    setError('');
    if (Object.keys(nextErrors).length) return;
    if (!uid || !token) {
      setError('This password reset link is invalid or has expired. Request a new link.');
      return;
    }

    setLoading(true);
    try {
      await authService.confirmPasswordReset({
        uid,
        token,
        newPassword: password,
        confirmPassword: confirmation,
      });
      setSuccess(true);
    } catch (requestError) {
      const backendErrors = requestError.response?.data?.new_password;
      if (Array.isArray(backendErrors) && backendErrors.length) {
        setErrors({ password: backendErrors.join(' ') });
      } else {
        setError(requestError.response?.data?.detail || getRequestFailureMessage(requestError));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="pw-login pw-reset-page">
      <div className="pw-login-grid" aria-hidden="true" />
      <div className="pw-login-glow pw-login-glow--one" aria-hidden="true" />
      <div className="pw-login-glow pw-login-glow--two" aria-hidden="true" />
      <section className="pw-login-panel pw-reset-panel">
        <a className="pw-login-brand pw-reset-brand" href="/" aria-label="PayWise sign in">
          <span className="pw-brand-mark">P</span>
          <span>Pay<span>Wise</span></span>
        </a>
        <div className="pw-panel-heading">
          <span className="pw-kicker">ACCOUNT ACCESS</span>
          <h2>{success ? 'Password updated.' : 'Choose a new password.'}</h2>
          <p>{success ? 'Your PayWise password has been changed.' : 'Set a new password for your account.'}</p>
        </div>

        {success ? (
          <a className="pw-signin-button pw-reset-return" href="/">
            <span>Return to sign in</span>
            <span className="pw-signin-arrow" aria-hidden="true">↗</span>
          </a>
        ) : (
          <form onSubmit={handleSubmit} className="pw-login-form" noValidate>
            <div className="pw-field">
              <label htmlFor="new-password">New password</label>
              <div className="pw-input-wrap">
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setErrors((current) => ({ ...current, password: '' }));
                  }}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'new-password-error' : undefined}
                />
              </div>
              {errors.password && <p id="new-password-error" className="pw-field-error" role="alert">{errors.password}</p>}
            </div>
            <div className="pw-field">
              <label htmlFor="confirm-password">Confirm new password</label>
              <div className="pw-input-wrap">
                <input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmation}
                  onChange={(event) => {
                    setConfirmation(event.target.value);
                    setErrors((current) => ({ ...current, confirmation: '' }));
                  }}
                  aria-invalid={Boolean(errors.confirmation)}
                  aria-describedby={errors.confirmation ? 'confirm-password-error' : undefined}
                />
              </div>
              {errors.confirmation && <p id="confirm-password-error" className="pw-field-error" role="alert">{errors.confirmation}</p>}
            </div>
            {error && <p className="pw-login-error" role="alert">{error}</p>}
            <button className="pw-signin-button" type="submit" disabled={loading}>
              <span>{loading ? 'Updating password…' : 'Update password'}</span>
              <span className="pw-signin-arrow" aria-hidden="true">↗</span>
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
