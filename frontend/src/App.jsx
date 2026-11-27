import { lazy, Suspense, useCallback, useState } from 'react';
import Login from './components/Login';
import { useEffect } from 'react';
import ResetPassword from './components/ResetPassword';
import { authService } from './services/authService';
import { sessionExpiredEvent } from './services/api';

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

  const handleLogout = useCallback(() => {
    authService.logout();
    setIsAuthenticated(false);
  }, []);

  useEffect(() => {
    window.addEventListener(sessionExpiredEvent, handleLogout);
    return () => window.removeEventListener(sessionExpiredEvent, handleLogout);
  }, [handleLogout]);

  if (!isAuthenticated) {
    return <Login onLogin={() => setIsAuthenticated(true)} />;
  }

  return (
    <Suspense fallback={<p role="status" className="p-5 text-sm">Loading your workspace…</p>}>
      <Workspace onLogout={handleLogout} />
    </Suspense>
  );
}
