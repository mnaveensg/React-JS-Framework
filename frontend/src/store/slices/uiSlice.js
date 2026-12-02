import { createSlice, nanoid } from '@reduxjs/toolkit';
import { STORAGE_KEYS } from '@/config/constants';

const readStorage = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage can be blocked (private mode, enterprise policy)
  }
};

const readTheme = () => {
  const stored = readStorage(STORAGE_KEYS.theme);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
};

const initialState = {
  theme: readTheme(),
  sidebarCollapsed: readStorage(STORAGE_KEYS.sidebarCollapsed) === 'true',
  mobileSidebarOpen: false,
  toasts: [],
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setTheme(state, action) {
      state.theme = action.payload;
    },
    toggleSidebarCollapsed(state) {
      state.sidebarCollapsed = !state.sidebarCollapsed;
    },
    setMobileSidebarOpen(state, action) {
      state.mobileSidebarOpen = action.payload;
    },
    pushToast: {
      reducer(state, action) {
        state.toasts.push(action.payload);
      },
      prepare(type, message) {
        return { payload: { id: nanoid(), type, message } };
      },
    },
    dismissToast(state, action) {
      state.toasts = state.toasts.filter((toast) => toast.id !== action.payload);
    },
  },
});

export const { setTheme, toggleSidebarCollapsed, setMobileSidebarOpen, pushToast, dismissToast } = uiSlice.actions;
export const uiReducer = uiSlice.reducer;
