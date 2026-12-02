import { Spinner } from '@/components/ui';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ROUTES } from '@/config/constants';
import { useAppSelector } from '@/store/hooks';
import { ForbiddenPage } from '@/pages/StatusPages';
import { usePermission } from './usePermission';

export const FullPageLoader = () => (
  <div className="flex min-h-dvh items-center justify-center">
    <Spinner className="size-8" />
  </div>
);

/** Everything under /app needs a session. Unauthenticated visitors go to the login page and come back afterwards. */
export const ProtectedRoute = () => {
  const status = useAppSelector((state) => state.auth.status);
  const location = useLocation();

  if (status === 'idle' || status === 'loading') return <FullPageLoader />;
  if (status !== 'authenticated') return <Navigate to={ROUTES.login} replace state={{ from: location.pathname }} />;
  return <Outlet />;
};

/** Screen-level authorisation in the UI. The API enforces the same rule independently. */
export const RequireAccess = ({ screenKey }) => {
  const { canRead } = usePermission(screenKey);
  return canRead ? <Outlet /> : <ForbiddenPage />;
};

/** /app lands on the first screen the user is allowed to see. */
export const AppIndexRedirect = () => {
  const firstRoute = useAppSelector(
    (state) => [...(state.auth.profile?.menu ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)[0]?.route,
  );
  return firstRoute ? <Navigate to={firstRoute} replace /> : <ForbiddenPage />;
};
