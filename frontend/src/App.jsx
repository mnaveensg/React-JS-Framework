import { Suspense, useEffect } from 'react';
import { Toaster } from '@/components/ui';
import { FullPageLoader } from '@/features/auth/guards';
import { useThemeEffect } from '@/hooks/useTheme';
import { useAppDispatch } from '@/store/hooks';
import { bootstrapSession } from '@/store/slices/authSlice';
import { AppRoutes } from './routes';

export const App = () => {
  const dispatch = useAppDispatch();
  useThemeEffect();

  // Try to restore the session from the httpOnly refresh cookie once on load.
  useEffect(() => {
    void dispatch(bootstrapSession());
  }, [dispatch]);

  return (
    <>
      <Suspense fallback={<FullPageLoader />}>
        <AppRoutes />
      </Suspense>
      <Toaster />
    </>
  );
};
