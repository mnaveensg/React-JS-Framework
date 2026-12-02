import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { ROUTES, SCREEN_KEYS } from '@/config/constants';
import { AppIndexRedirect, ProtectedRoute, RequireAccess } from '@/features/auth/guards';
import { NotFoundPage } from '@/pages/StatusPages';

const HomePage = lazy(() => import('@/features/home/HomePage'));
const LoginPage = lazy(() => import('@/features/auth/LoginPage'));

const SCREEN_ROUTES = [
  {
    route: ROUTES.dashboard,
    screenKey: SCREEN_KEYS.dashboard,
    Page: lazy(() => import('@/features/dashboard/DashboardPage')),
  },
  {
    route: ROUTES.overview,
    screenKey: SCREEN_KEYS.overview,
    Page: lazy(() => import('@/features/overview/OverviewPage')),
  },
  { route: ROUTES.users, screenKey: SCREEN_KEYS.users, Page: lazy(() => import('@/features/users/UsersPage')) },
  { route: ROUTES.roles, screenKey: SCREEN_KEYS.roles, Page: lazy(() => import('@/features/roles/RolesPage')) },
  {
    route: ROUTES.departments,
    screenKey: SCREEN_KEYS.departments,
    Page: lazy(() => import('@/features/departments/DepartmentsPage')),
  },
  {
    route: ROUTES.roleDepartments,
    screenKey: SCREEN_KEYS.roleDepartments,
    Page: lazy(() => import('@/features/roleDepartments/RoleDepartmentsPage')),
  },
  {
    route: ROUTES.screenAccess,
    screenKey: SCREEN_KEYS.screenAccess,
    Page: lazy(() => import('@/features/screenAccess/ScreenAccessPage')),
  },
  {
    route: ROUTES.auditLogs,
    screenKey: SCREEN_KEYS.auditLogs,
    Page: lazy(() => import('@/features/audit/AuditLogsPage')),
  },
];

const stripAppPrefix = (route) => route.replace(`${ROUTES.app}/`, '');

/** Add a screen: lazy-import it above, then one <Route> here (and a row in dbo.Screens + NAV_ICONS). */
export const AppRoutes = () => (
  <Routes>
    <Route path={ROUTES.home} element={<HomePage />} />
    <Route path={ROUTES.login} element={<LoginPage />} />

    <Route path={ROUTES.app} element={<ProtectedRoute />}>
      <Route element={<AppLayout />}>
        <Route index element={<AppIndexRedirect />} />

        {SCREEN_ROUTES.map(({ route, screenKey, Page }) => (
          <Route key={screenKey} element={<RequireAccess screenKey={screenKey} />}>
            <Route path={stripAppPrefix(route)} element={<Page />} />
          </Route>
        ))}

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Route>

    <Route path="*" element={<NotFoundPage />} />
  </Routes>
);
