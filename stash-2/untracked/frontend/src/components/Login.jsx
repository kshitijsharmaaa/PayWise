import { useState } from 'react';
import { lazy, Suspense } from 'react';
import ProfessionalWalkers from './ProfessionalWalkers';
import api from '../services/api';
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
  const [forgotPassword, setForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetMessage, setResetMessage] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (!username.trim()) {
      setError('Enter your username or email.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setLoading(true);

    try {
      await onLogin(username.trim(), password);
    } catch (err) {
      setError(
        err.response?.status === 401 || err.response?.status === 400
          ? 'Invalid username or password.'
          : 'Unable to connect to the server. Check that the backend is running.'
      );
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordResetRequest(event) {
    event.preventDefault();
    setError('');
    setResetMessage('');
    if (!resetEmail.trim()) {
      setError('Enter your email address.');
      return;
    }
    setLoading(true);
    try {
      const response = await api.post(
        '/auth/password-reset/',
        { email: resetEmail.trim() },
        { skipAuth: true, skipAuthRefresh: true },
      );
      setResetMessage(response.data.detail);
    } catch (requestError) {
      setError(requestError.response?.status === 429
        ? 'Too many reset requests. Please try again later.'
        : 'We could not process the request right now. Please try again later.');
    } finally {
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
              <span className="pw-kicker">{forgotPassword ? 'ACCOUNT RECOVERY' : 'GOOD TO HAVE YOU BACK'}</span>
              <h2>{forgotPassword ? 'Reset your password.' : 'Welcome back.'}</h2>
              <p>{forgotPassword ? 'Enter your account email and we’ll send a secure reset link if it matches an active account.' : 'Sign in to pick up where you left off.'}</p>
            </div>

            {forgotPassword ? <form onSubmit={handlePasswordResetRequest} className="pw-login-form">
              <div className="pw-field">
                <label htmlFor="reset-email">Email address</label>
                <div className="pw-input-wrap">
                  <span aria-hidden="true">＠</span>
                  <input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    placeholder="Enter your account email"
                    value={resetEmail}
                    onChange={(event) => setResetEmail(event.target.value)}
                    required
                  />
                </div>
              </div>
              {error && <p role="alert" className="pw-login-error">{error}</p>}
              {resetMessage && <p role="status" className="pw-reset-success">{resetMessage}</p>}
              <button className="pw-signin-button" type="submit" disabled={loading}>
                <span>{loading ? 'Sending request…' : 'Send reset link'}</span>
                <span className="pw-signin-arrow" aria-hidden="true">↗</span>
              </button>
              <button type="button" className="pw-text-button" onClick={() => { setForgotPassword(false); setError(''); setResetMessage(''); }}>
                Return to sign in
              </button>
            </form> : <form onSubmit={handleSubmit} className="pw-login-form">
              <div className="pw-field">
                  <label htmlFor="username">Username or email</label>
                <div className="pw-input-wrap">
                  <span aria-hidden="true">◎</span>
                  <input
                    id="username"
                    autoComplete="username"
                    placeholder="Enter your username or email"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="pw-field">
                <div className="pw-label-row"><label htmlFor="password">Password</label><button type="button" className="pw-text-button" onClick={() => { setForgotPassword(true); setResetEmail(username.includes('@') ? username.trim() : ''); setError(''); }}>Forgot password?</button></div>
                <div className="pw-input-wrap">
                  <span aria-hidden="true">⌑</span>
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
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
              </div>

              {error && <p role="alert" className="pw-login-error">{error}</p>}

              <button className="pw-signin-button" type="submit" disabled={loading}>
                <span>{loading ? 'Signing you in…' : 'Sign in to PayWise'}</span>
                <span className="pw-signin-arrow" aria-hidden="true">↗</span>
              </button>
            </form>}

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

