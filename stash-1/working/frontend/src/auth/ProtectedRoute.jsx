import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './useAuth';

export default function ProtectedRoute({ requiredRole }) {
  const { isAuthenticated, mustChangePassword, dashboardRole, roleLoading } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }

  // Password changes do not depend on role resolution; allowing this route
  // avoids trapping first-login users with older JWTs on a loading screen.
  if (roleLoading && location.pathname !== '/change-password') {
    return <div role="status" className="flex min-h-screen items-center justify-center bg-[#faf8f3] text-sm font-medium text-[#777166]">Loading your PayWise workspace…</div>;
  }

  if (requiredRole && dashboardRole !== requiredRole) {
    const home = dashboardRole === 'hr' ? '/' : dashboardRole === 'employee' ? '/employee' : '/access-required';
    return <Navigate to={home} replace />;
  }

  return <Outlet />;
}
