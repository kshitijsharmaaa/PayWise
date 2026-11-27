import { lazy, Suspense, useCallback, useState } from 'react';
import Login from './components/Login';
import { useEffect } from 'react';
import ResetPassword from './components/ResetPassword';
import ChangePasswordPage from './pages/ChangePasswordPage';
import { authService, requiresPasswordChange } from './services/authService';
import { passwordChangeRequiredEvent, sessionExpiredEvent } from './services/api';

const Workspace = lazy(() => import('./Workspace'));

export default function App() {
  if (['/reset-password', '/reset-password/'].includes(window.location.pathname)) {
    return <ResetPassword />;
  }

  return <PayWiseApp />;
}

function PayWiseApp() {
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => Boolean(localStorage.getItem('paywise_access_token'))
  );

  const [mustChangePassword, setMustChangePassword] = useState(requiresPasswordChange);
  const [changingPassword, setChangingPassword] = useState(false);

  const handleLogout = useCallback(() => {
    authService.logout();
    setIsAuthenticated(false);
    setMustChangePassword(false);
    setChangingPassword(false);
  }, []);

  useEffect(() => {
    window.addEventListener(sessionExpiredEvent, handleLogout);
    const requireChange = () => setMustChangePassword(true);
    window.addEventListener(passwordChangeRequiredEvent, requireChange);
    return () => {
      window.removeEventListener(sessionExpiredEvent, handleLogout);
      window.removeEventListener(passwordChangeRequiredEvent, requireChange);
    };
  }, [handleLogout]);

  if (!isAuthenticated) {
    return <Login onLogin={() => {
      setMustChangePassword(requiresPasswordChange());
      setIsAuthenticated(true);
    }} />;
  }

  if (mustChangePassword || changingPassword) {
    return <ChangePasswordPage mustChangePassword={mustChangePassword} logout={handleLogout} onComplete={() => {
      setMustChangePassword(false);
      setChangingPassword(false);
    }} />;
  }

  return (
    <Suspense fallback={<p role="status" className="p-5 text-sm">Loading your workspace…</p>}>
      <Workspace onLogout={handleLogout} onChangePassword={() => setChangingPassword(true)} />
    </Suspense>
  );
}
