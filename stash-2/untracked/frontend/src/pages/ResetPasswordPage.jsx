import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../services/api';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [complete, setComplete] = useState(false);
  const [loading, setLoading] = useState(false);
  const uid = searchParams.get('uid') || '';
  const token = searchParams.get('token') || '';

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!uid || !token) {
      setError('This password reset link is invalid or incomplete. Request a new link.');
      return;
    }
    if (!password) {
      setError('Enter a new password.');
      return;
    }
    if (!confirmation) {
      setError('Confirm your new password.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/password-reset/confirm/', {
        uid,
        token,
        new_password: password,
        confirm_password: confirmation,
      }, { skipAuth: true, skipAuthRefresh: true });
      setComplete(true);
      setPassword('');
      setConfirmation('');
    } catch (requestError) {
      const data = requestError.response?.data;
      const detail = data?.token?.[0] || data?.new_password?.[0] || data?.detail;
      setError(typeof detail === 'string' ? detail : 'The reset link is invalid or expired, or the password does not meet the account policy.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="pw-reset-page">
      <section className="pw-reset-card">
        <Link to="/login" className="pw-reset-brand" aria-label="PayWise sign in">P <span>PayWise</span></Link>
        <p className="pw-reset-eyebrow">ACCOUNT SECURITY</p>
        <h1>{complete ? 'Password updated.' : 'Choose a new password.'}</h1>
        {complete ? <>
          <p className="pw-reset-copy">Your password was changed. You can now sign in with the new password.</p>
          <Link to="/login" className="pw-reset-submit">Return to sign in</Link>
        </> : <>
          <p className="pw-reset-copy">Use a strong password you have not used for this account before.</p>
          <form onSubmit={submit} className="pw-reset-form">
            <label htmlFor="new-password">New password</label>
            <input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
            <label htmlFor="confirm-password">Confirm new password</label>
            <input id="confirm-password" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required />
            {error && <p role="alert" className="pw-reset-error">{error}</p>}
            <button type="submit" className="pw-reset-submit" disabled={loading}>{loading ? 'Updating password…' : 'Save new password'}</button>
          </form>
        </>}
      </section>
    </main>
  );
}
