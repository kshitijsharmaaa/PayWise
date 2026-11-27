import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, LockKeyhole, LoaderCircle, UserRound, WalletCards } from 'lucide-react';
import { useAuth } from '../auth/useAuth';

function safeDestination(from) {
  const candidate = typeof from === 'string' ? from : from?.pathname;
  if (
    typeof candidate !== 'string'
    || !candidate.startsWith('/')
    || candidate.startsWith('//')
    || candidate.includes('\\')
  ) {
    return '/';
  }

  try {
    const url = new URL(candidate, window.location.origin);
    if (
      url.origin !== window.location.origin
      || url.pathname.startsWith('//')
      || url.pathname === '/login'
    ) {
      return '/';
    }
    const search = typeof from === 'object' ? from.search || '' : url.search;
    const hash = typeof from === 'object' ? from.hash || '' : url.hash;
    return `${url.pathname}${search}${hash}`;
  } catch {
    return '/';
  }
}

function getLoginError(error) {
  if (error.response?.status === 401 || error.response?.status === 400) {
    return 'That username and password combination was not recognized.';
  }
  if (error.response) {
    return 'PayWise could not sign you in right now. Please try again shortly.';
  }
  return 'Unable to reach PayWise. Check your connection and try again.';
}

export default function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  if (isAuthenticated) {
    return <Navigate to={safeDestination(location.state?.from)} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!username.trim()) nextErrors.username = 'Enter your username.';
    if (!password) nextErrors.password = 'Enter your password.';
    setFieldErrors(nextErrors);
    setErrorMessage('');
    if (Object.keys(nextErrors).length) return;

    setIsSubmitting(true);
    try {
      await login({ username: username.trim(), password });
      navigate(safeDestination(location.state?.from), { replace: true });
    } catch (error) {
      setErrorMessage(getLoginError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-slate-950 text-slate-100">
      <div className="pointer-events-none absolute -left-40 -top-48 h-[28rem] w-[28rem] rounded-full bg-indigo-600/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-48 -right-32 h-[30rem] w-[30rem] rounded-full bg-cyan-500/10 blur-3xl" />

      <div className="relative mx-auto grid min-h-screen max-w-7xl items-center gap-12 px-5 py-10 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:px-12">
        <section className="hidden lg:block">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 shadow-lg shadow-indigo-500/20">
              <WalletCards className="h-6 w-6 text-white" />
            </div>
            <div>
              <p className="text-xl font-bold tracking-tight text-white">PayWise</p>
              <p className="text-xs text-slate-400">Payroll &amp; Salary Tracking</p>
            </div>
          </div>

          <div className="mt-20 max-w-xl">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-400/20 bg-indigo-400/10 px-3 py-1.5 text-xs font-medium text-indigo-200">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />
              Your people and payroll, in one place
            </p>
            <h1 className="text-5xl font-bold leading-[1.12] tracking-tight text-white xl:text-6xl">
              A clearer way to manage <span className="text-indigo-300">payroll.</span>
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-slate-400">
              Sign in to review your PayWise workspace and continue managing the details that keep your team moving.
            </p>
          </div>

          <div className="mt-16 grid max-w-lg grid-cols-3 gap-3">
            {[
              ['People', 'Employee records'],
              ['Time', 'Attendance & leave'],
              ['Payroll', 'Compensation overview'],
            ].map(([title, subtitle]) => (
              <div key={title} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-sm font-semibold text-slate-200">{title}</p>
                <p className="mt-1 text-[11px] leading-4 text-slate-500">{subtitle}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 shadow-lg shadow-indigo-500/20">
              <WalletCards className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-lg font-bold tracking-tight text-white">PayWise</p>
              <p className="text-[11px] text-slate-400">Payroll &amp; Salary Tracking</p>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-800 bg-slate-900/85 p-6 shadow-2xl shadow-black/30 backdrop-blur sm:p-9">
            <div className="mb-8">
              <p className="text-sm font-semibold text-indigo-300">Welcome back</p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">Sign in to PayWise</h2>
              <p className="mt-2 text-sm text-slate-400">Use your account credentials to continue.</p>
            </div>

            {errorMessage && (
              <div role="alert" className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div>
                <label htmlFor="username" className="mb-2 block text-sm font-medium text-slate-200">
                  Username
                </label>
                <div className={`flex items-center rounded-xl border bg-slate-950/70 transition focus-within:ring-2 ${fieldErrors.username ? 'border-rose-500/60 focus-within:ring-rose-500/20' : 'border-slate-700 focus-within:border-indigo-400 focus-within:ring-indigo-500/20'}`}>
                  <UserRound className="ml-3.5 h-4 w-4 shrink-0 text-slate-500" />
                  <input
                    id="username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck="false"
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.username)}
                    aria-describedby={fieldErrors.username ? 'username-error' : undefined}
                    className="w-full bg-transparent px-3 py-3.5 text-sm text-white outline-none placeholder:text-slate-600"
                    placeholder="Enter your username"
                  />
                </div>
                {fieldErrors.username && <p id="username-error" className="mt-1.5 text-xs text-rose-300">{fieldErrors.username}</p>}
              </div>

              <div>
                <label htmlFor="password" className="mb-2 block text-sm font-medium text-slate-200">
                  Password
                </label>
                <div className={`flex items-center rounded-xl border bg-slate-950/70 transition focus-within:ring-2 ${fieldErrors.password ? 'border-rose-500/60 focus-within:ring-rose-500/20' : 'border-slate-700 focus-within:border-indigo-400 focus-within:ring-indigo-500/20'}`}>
                  <LockKeyhole className="ml-3.5 h-4 w-4 shrink-0 text-slate-500" />
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                    className="w-full bg-transparent px-3 py-3.5 text-sm text-white outline-none placeholder:text-slate-600"
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="mr-2 rounded-lg p-2 text-slate-500 transition hover:bg-slate-800 hover:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-400/50"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {fieldErrors.password && <p id="password-error" className="mt-1.5 text-xs text-rose-300">{fieldErrors.password}</p>}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/40 transition hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:ring-offset-2 focus:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSubmitting ? (
                  <><LoaderCircle className="h-4 w-4 animate-spin" /> Signing in…</>
                ) : (
                  <>Sign in <ArrowRight className="h-4 w-4" /></>
                )}
              </button>
            </form>

            <p className="mt-7 text-center text-[11px] leading-5 text-slate-500">
              Your account is protected by PayWise authentication.
            </p>
          </div>
          <p className="mt-6 text-center text-[11px] text-slate-600">PayWise · Payroll &amp; Salary Tracking</p>
        </section>
      </div>
    </main>
  );
}
