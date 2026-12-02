import { useAppSelector } from '@/store/hooks';

/** Read/write grant of the signed-in user for a screen. The server enforces the same rules; this only shapes the UI. */
export const usePermission = (screenKey) => {
  const grant = useAppSelector((state) => state.auth.profile?.permissions[screenKey]);
  return { canRead: grant?.read ?? false, canWrite: grant?.write ?? false };
};
