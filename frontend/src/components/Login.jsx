import { useState } from 'react';
import { authService } from '../services/authService';
import { useRef } from 'react';
import { getLoginFailureMessage, getRequestFailureMessage, isValidEmail, prepareLoginCredentials, validateLoginFields } from '../services/authValidation';
import { lazy, Suspense } from 'react';
import ProfessionalWalkers from './ProfessionalWalkers';
import '../login.css';

const LoginCharacterScene = lazy(() => import('./LoginCharacterScene'));

const workCards = [
  { label: 'PAYROLL', detail: 'Monthly cycle', icon: '▤', className: 'work-card--payroll' },
  { label: 'ATTENDANCE', detail: 'Team activity', icon: '◷', className: 'work-card--attendance' },
  { label: 'EMPLOYEES', detail: 'People first', icon: '♙', className: 'work-card--people' },
];

export default function Login({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [characterFallback, setCharacterFallback] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [forgotPassword, setForgotPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [resetNotice, setResetNotice] = useState(null);
  const submitLock = useRef(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitLock.current) return;
    const validationErrors = validateLoginFields(username, password);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length) return;

    setError('');
    submitLock.current = true;
    setLoading(true);

    try {
      const credentials = prepareLoginCredentials(username, password);
      await authService.login(credentials.username, credentials.password);
      onLogin();
    } catch (err) {
      setError(getLoginFailureMessage(err));
    } finally {
      submitLock.current = false;
      setLoading(false);
    }
  }

  async function handlePasswordResetRequest(event) {
    event.preventDefault();
    if (submitLock.current) return;
    if (!forgotEmail.trim()) {
      setForgotError('Email address is required.');
      setResetNotice(null);
      return;
    }
    if (!isValidEmail(forgotEmail)) {
      setForgotError('Enter a valid email address.');
      setResetNotice(null);
      return;
    }

    setForgotError('');
    setResetNotice(null);
    submitLock.current = true;
    setLoading(true);
    try {
      const result = await authService.requestPasswordReset(forgotEmail.trim());
      setResetNotice({
        message: result.detail,
        emailConfigured: result.email_delivery_configured,
      });
    } catch (requestError) {
      setForgotError(getRequestFailureMessage(requestError));
    } finally {
      submitLock.current = false;
      setLoading(false);
    }
  }

  return (
    <main className="pw-login">
      <div className="pw-login-grid" aria-hidden="true" />
      <div className="pw-login-glow pw-login-glow--one" aria-hidden="true" />
      <div className="pw-login-glow pw-login-glow--two" aria-hidden="true" />

      <header className="pw-login-topbar">
        <a className="pw-login-brand" href="#login" aria-label="PayWise home">
          <span className="pw-brand-mark">P</span>
          <span>Pay<span>Wise</span></span>
        </a>
        <span className="pw-topbar-note">
          <span className="pw-live-dot" /> PEOPLE · PAYROLL · PROGRESS
        </span>
      </header>

      <section className="pw-login-stage" id="login">
        <div className="pw-login-copy">
          <span className="pw-kicker">A BETTER WAY TO WORK</span>
          <h1>
            People make
            <br />
            everything <em>work.</em>
          </h1>
          <p className="pw-login-description">
            Your people, attendance and payroll.
            <br />
            All moving forward, together.
          </p>

          <div className="pw-feature-pills">
            <span>✳ People first</span>
            <span>↗ Work smarter</span>
          </div>

          <div className="pw-office-scene" aria-label="Illustration of busy professionals at work">
            <div className="pw-scene-window">
              <span /><span /><span />
            </div>
            <div className="pw-scene-plant">♣</div>
            <div className="pw-scene-desk" />
            <div className="pw-scene-monitor"><span>PW</span></div>
            <div className="pw-scene-floor" />
            <Suspense fallback={(
              <div className="pw-login-character-stage">
                <ProfessionalWalkers />
              </div>
            )}>
              <LoginCharacterScene onFallbackChange={setCharacterFallback} />
            </Suspense>

            {workCards.map((card) => (
              <div className={`pw-work-card ${card.className}`} key={card.label}>
                <span className="pw-work-icon">{card.icon}</span>
                <span>
                  <strong>{card.label}</strong>
                  <small>{card.detail}</small>
                </span>
                <span className="pw-card-status" />
              </div>
            ))}

            <div className="pw-scene-caption">
              <span className="pw-caption-line" />
              <span>{characterFallback ? 'TEMPORARY CSS FALLBACK · 3D MODELS NOT READY' : 'BUSY DAYS. BETTER SYSTEMS.'}</span>
            </div>
          </div>
        </div>

        <div className="pw-login-panel-wrap">
          <div className="pw-panel-orbit pw-panel-orbit--one" aria-hidden="true" />
          <div className="pw-panel-orbit pw-panel-orbit--two" aria-hidden="true" />

          <section className="pw-login-panel">
            <div className="pw-panel-brand">
              <span className="pw-brand-mark">P</span>
              <div>
                <strong>PayWise</strong>
                <small>YOUR WORKSPACE</small>
              </div>
            </div>

            <div className="pw-panel-heading">
              <span className="pw-kicker">{forgotPassword ? 'ACCOUNT ACCESS' : 'GOOD TO HAVE YOU BACK'}</span>
              <h2>{forgotPassword ? 'Reset your password.' : 'Welcome back.'}</h2>
              <p>{forgotPassword ? 'Enter your registered email address and we’ll help you get back in.' : 'Sign in to pick up where you left off.'}</p>
            </div>

            {forgotPassword ? (
              <form onSubmit={handlePasswordResetRequest} className="pw-login-form" noValidate>
                <div className="pw-field">
                  <label htmlFor="reset-email">Email address</label>
                  <div className="pw-input-wrap">
                    <span aria-hidden="true">✉</span>
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      placeholder="Enter your email address"
                      value={forgotEmail}
                      onChange={(event) => {
                        setForgotEmail(event.target.value);
                        setForgotError('');
                        setResetNotice(null);
                      }}
                      aria-invalid={Boolean(forgotError)}
                      aria-describedby={forgotError ? 'reset-email-error' : undefined}
                    />
                  </div>
                  {forgotError && <p id="reset-email-error" className="pw-field-error" role="alert">{forgotError}</p>}
                </div>

                {resetNotice && (
                  <div className="pw-login-info" role="status">
                    <p>{resetNotice.message}</p>
                    {!resetNotice.emailConfigured && (
                      <p className="pw-login-setup-note">Email delivery is not configured for this development environment. Ask the administrator to configure the backend email settings.</p>
                    )}
                  </div>
                )}

                <button className="pw-signin-button" type="submit" disabled={loading}>
                  <span>{loading ? 'Submitting request…' : 'Send reset instructions'}</span>
                  <span className="pw-signin-arrow" aria-hidden="true">↗</span>
                </button>
                <button
                  className="pw-text-link pw-back-to-login"
                  type="button"
                  onClick={() => {
                    setForgotPassword(false);
                    setForgotError('');
                    setResetNotice(null);
                  }}
                >
                  Back to sign in
                </button>
              </form>
            ) : (
              <form onSubmit={handleSubmit} className="pw-login-form" noValidate>
                <div className="pw-field">
                  <label htmlFor="username">Username or email</label>
                  <div className="pw-input-wrap">
                    <span aria-hidden="true">◎</span>
                    <input
                      id="username"
                      autoComplete="username"
                      placeholder="Enter your username or email"
                      required
                      value={username}
                      onChange={(event) => {
                        setUsername(event.target.value);
                        setFieldErrors((current) => ({ ...current, username: '' }));
                        setError('');
                      }}
                      aria-invalid={Boolean(fieldErrors.username)}
                      aria-describedby={fieldErrors.username ? 'username-error' : undefined}
                    />
                  </div>
                  {fieldErrors.username && <p id="username-error" className="pw-field-error" role="alert">{fieldErrors.username}</p>}
                </div>

                <div className="pw-field">
                  <label htmlFor="password">Password</label>
                  <div className="pw-input-wrap">
                    <span aria-hidden="true">⌑</span>
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      required
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setFieldErrors((current) => ({ ...current, password: '' }));
                        setError('');
                      }}
                      aria-invalid={Boolean(fieldErrors.password)}
                      aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                    />
                    <button
                      className="pw-password-toggle"
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  {fieldErrors.password && <p id="password-error" className="pw-field-error" role="alert">{fieldErrors.password}</p>}
                </div>

                <button
                  className="pw-text-link pw-forgot-link"
                  type="button"
                  onClick={() => {
                    setForgotPassword(true);
                    setError('');
                    setFieldErrors({});
                  }}
                >
                  Forgot password?
                </button>

                {error && <p role="alert" className="pw-login-error">{error}</p>}

                <button className="pw-signin-button" type="submit" disabled={loading}>
                  <span>{loading ? 'Signing you in…' : 'Sign in to PayWise'}</span>
                  <span className="pw-signin-arrow" aria-hidden="true">↗</span>
                </button>
              </form>
            )}

            <div className="pw-security-note">
              <span className="pw-security-icon">◇</span>
              <span>Your workspace, securely connected.</span>
            </div>
            <p className="pw-panel-footer">MADE FOR THE PEOPLE BEHIND THE WORK.</p>
          </section>
        </div>
      </section>

      <footer className="pw-login-footer">
        <span>© 2026 PayWise</span>
        <span>Built around people, powered by clarity.</span>
        <span>PEOPLE OPERATIONS · SIMPLIFIED</span>
      </footer>
    </main>
  );
}

