import { configureStore } from '@reduxjs/toolkit';
import { STORAGE_KEYS } from '@/config/constants';
import { configureSessionHandlers } from '@/lib/http';
import { queryClient } from '@/lib/queryClient';
import { tokenStore } from '@/lib/tokenStore';
import { authReducer, sessionExpired, sessionRefreshed } from './slices/authSlice';
import { notificationReducer, resetNotifications } from './slices/notificationSlice';
import { uiReducer } from './slices/uiSlice';

export const store = configureStore({
  reducer: { auth: authReducer, ui: uiReducer, notifications: notificationReducer },
});

configureSessionHandlers({
  onSessionRefreshed: (session) => store.dispatch(sessionRefreshed(session.profile)),
  onSessionExpired: () => {
    tokenStore.clear();
    queryClient.clear();
    store.dispatch(resetNotifications());
    store.dispatch(sessionExpired());
  },
});

// Persist only the preferences the user chose; everything else is rebuilt from the server.
let persisted = { theme: store.getState().ui.theme, sidebarCollapsed: store.getState().ui.sidebarCollapsed };
store.subscribe(() => {
  const { theme, sidebarCollapsed } = store.getState().ui;
  if (theme === persisted.theme && sidebarCollapsed === persisted.sidebarCollapsed) return;
  persisted = { theme, sidebarCollapsed };
  try {
    localStorage.setItem(STORAGE_KEYS.theme, theme);
    localStorage.setItem(STORAGE_KEYS.sidebarCollapsed, String(sidebarCollapsed));
  } catch {
    // storage blocked: preferences last for this session only
  }
});
