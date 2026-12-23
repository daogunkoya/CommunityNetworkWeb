import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Loader2 } from 'lucide-react';
import { signInUrl } from '@/lib/returnTo';

interface ProtectedRouteProps {
  children: ReactNode;
  requireAdmin?: boolean;
}

export function ProtectedRoute({ children, requireAdmin = false }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  // Show loading spinner while checking authentication
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-blue-600" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  // Redirect to login if not authenticated, keeping the original path for after sign-in
  if (!user) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to={signInUrl(from)} state={{ from: location }} replace />;
  }

  // Redirect to dashboard if user exists but lacks admin privileges
  if (requireAdmin && (user as any).role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }

  // Render children if authenticated
  return <>{children}</>;
}
