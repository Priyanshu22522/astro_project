import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../../context/AuthContext';
import { Spinner } from '../ui/Primitives';

export default function ProtectedRoute({ roles = null }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Spinner label="Checking your session…" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (roles && !roles.includes(user.role)) {
    const fallback =
      user.role === 'pandit' ? '/pandit' : user.role === 'admin' || user.role === 'staff' ? '/admin' : '/account';
    return <Navigate to={fallback} replace />;
  }

  return <Outlet />;
}
