import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import './ChangePasswordPage.css';

function describeError(error) {
  const data = error.response?.data;
  if (data && typeof data === 'object') {
    const messages = Object.entries(data).flatMap(([field, value]) => {
      const details = Array.isArray(value) ? value : [value];
      return details.map((detail) => `${field === 'detail' ? '' : `${field.replaceAll('_', ' ')}: `}${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
    });
    if (messages.length) return messages.join(' ');
  }
  return error.response ? 'Password could not be changed. Check the entered values.' : 'Could not reach PayWise. Check the backend connection and try again.';
}

export default function ChangePasswordPage() {
  const { changePassword, mustChangePassword, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm_password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (form.new_password !== form.confirm_password) {
      setError('New password and confirmation do not match.');
      return;
    }
    setLoading(true);
    try {
      await changePassword(form);
      navigate('/', { replace: true });
    } catch (requestError) {
      setError(describeError(requestError));
    } finally {
      setLoading(false);
    }
  }

  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  return (
    <main className="pw-login pw-change-password">
      <header className="pw-login-topbar">
        <a className="pw-login-brand" href="/" aria-label="PayWise home">
          <span className="pw-brand-mark">P</span><span>Pay<span>Wise</span></span>
        </a>
        <button type="button" onClick={logout} className="pw-change-password__logout rounded-lg border border-slate-600 px-3 py-2 text-sm text-slate-200 transition hover:bg-slate-800">Log out</button>
      </header>
      <section className="mx-auto flex min-h-[75vh] w-full max-w-xl items-center px-5 py-12">
        <div className="pw-change-password__card w-full rounded-2xl border border-slate-700 bg-slate-900/90 p-6 shadow-2xl sm:p-9">
          <p className="pw-kicker">ACCOUNT SECURITY</p>
          <h1 className="pw-change-password__title mt-3 text-3xl font-semibold tracking-tight text-white">{mustChangePassword ? 'Set your password' : 'Change password'}</h1>
          <p className="pw-change-password__intro mt-2 text-sm leading-6 text-slate-300">
            {mustChangePassword ? 'Choose a new password to finish setting up your PayWise account.' : 'Update your password. For security, password changes are available once every 50 days.'}
          </p>
          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {[
              ['current_password', 'Current password', 'current-password'],
              ['new_password', 'New password', 'new-password'],
              ['confirm_password', 'Confirm new password', 'new-password'],
            ].map(([name, label, autoComplete]) => (
              <label key={name} className="pw-change-password__label block space-y-1.5 text-sm font-medium text-slate-200">
                {label}
                <input
                  required name={name} type="password" autoComplete={autoComplete}
                  value={form[name]} onChange={update}
                  className="pw-change-password__input w-full rounded-lg border border-slate-600 bg-slate-800 px-3 py-2.5 text-white outline-none transition placeholder:text-slate-500 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/30"
                />
              </label>
            ))}
            <p className="pw-change-password__help text-xs leading-5 text-slate-400">Your new password must meet PayWise’s password security rules. Your current password is required.</p>
            {error && <p role="alert" className="pw-change-password__error rounded-lg border border-rose-700/70 bg-rose-950/60 px-3 py-2 text-sm text-rose-200">{error}</p>}
            <button disabled={loading} type="submit" className="pw-change-password__submit w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-wait disabled:opacity-60">
              {loading ? 'Saving password…' : 'Save new password'}
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
