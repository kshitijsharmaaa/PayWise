import { useState } from 'react';
import { authService } from '../services/authService';
import '../login.css';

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

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      await authService.login(username.trim(), password);
      onLogin();
    } catch (err) {
      setError(
        err.response?.status === 401
          ? 'Invalid username or password.'
          : 'Unable to connect to the server. Check that the backend is running.'
      );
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

            <div className="pw-runner-lane">
              <div className="pw-runner pw-runner--male" aria-label="Male professional running to the right">
                <span className="pw-runner-shadow" />
                <span className="pw-runner-person pw-male-person">
                  <span className="pw-person-head">●</span>
                  <span className="pw-person-body" />
                  <span className="pw-person-arm pw-arm-one" />
                  <span className="pw-person-arm pw-arm-two" />
                  <span className="pw-person-leg pw-leg-one" />
                  <span className="pw-person-leg pw-leg-two" />
                  <span className="pw-person-bag">▰</span>
                </span>
              </div>
              <div className="pw-runner pw-runner--female" aria-label="Female professional running to the left">
                <span className="pw-runner-shadow" />
                <span className="pw-runner-person pw-female-person">
                  <span className="pw-person-head">●</span>
                  <span className="pw-person-hair" />
                  <span className="pw-person-body" />
                  <span className="pw-person-arm pw-arm-one" />
                  <span className="pw-person-arm pw-arm-two" />
                  <span className="pw-person-leg pw-leg-one" />
                  <span className="pw-person-leg pw-leg-two" />
                  <span className="pw-person-bag">▰</span>
                </span>
              </div>
            </div>

            <div className="pw-scene-caption">
              <span className="pw-caption-line" />
              <span>BUSY DAYS. BETTER SYSTEMS.</span>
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
              <span className="pw-kicker">GOOD TO HAVE YOU BACK</span>
              <h2>Welcome back.</h2>
              <p>Sign in to pick up where you left off.</p>
            </div>

            <form onSubmit={handleSubmit} className="pw-login-form">
              <div className="pw-field">
                <label htmlFor="username">Username</label>
                <div className="pw-input-wrap">
                  <span aria-hidden="true">◎</span>
                  <input
                    id="username"
                    autoComplete="username"
                    placeholder="Enter your username"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    required
                  />
                </div>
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
            </form>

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

