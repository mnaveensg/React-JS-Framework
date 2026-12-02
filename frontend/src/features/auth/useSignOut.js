import { useNavigate } from 'react-router-dom';
import { ROUTES } from '@/config/constants';
import { queryClient } from '@/lib/queryClient';
import { useAppDispatch } from '@/store/hooks';
import { logout } from '@/store/slices/authSlice';
import { resetNotifications } from '@/store/slices/notificationSlice';

/** Ends the session and leaves nothing of this user in memory for the next person on this browser. */
export const useSignOut = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  return async () => {
    await dispatch(logout());
    queryClient.clear();
    dispatch(resetNotifications());
    navigate(ROUTES.login, { replace: true });
  };
};
