import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { API_PATHS } from '@/config/constants';
import { apiGet, apiGetPage, apiPatch, apiPost } from '@/lib/http';

const NOTIFICATION_PAGE_SIZE = 20;

const initialState = { items: [], nextCursor: null, unreadCount: 0, status: 'idle' };

export const fetchUnreadCount = createAsyncThunk('notifications/fetchUnreadCount', async () => {
  const { count } = await apiGet(`${API_PATHS.notifications}/unread-count`);
  return count;
});

/** `more: false` reloads from the newest; `more: true` appends the next page (infinite scroll in the popup). */
export const fetchNotifications = createAsyncThunk(
  'notifications/fetchPage',
  async ({ more }, { getState }) => {
    const cursor = more ? getState().notifications.nextCursor : null;
    const page = await apiGetPage(API_PATHS.notifications, {
      limit: NOTIFICATION_PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });
    return { items: page.items, nextCursor: page.nextCursor, append: more };
  },
  { condition: ({ more }, { getState }) => !more || getState().notifications.nextCursor !== null },
);

export const markNotificationRead = createAsyncThunk('notifications/markRead', async (id) => {
  await apiPatch(`${API_PATHS.notifications}/${id}/read`);
  return id;
});

export const markAllNotificationsRead = createAsyncThunk('notifications/markAllRead', async () => {
  await apiPost(`${API_PATHS.notifications}/read-all`);
});

const notificationSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    resetNotifications: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchUnreadCount.fulfilled, (state, action) => {
        state.unreadCount = action.payload;
      })
      .addCase(fetchNotifications.pending, (state, action) => {
        state.status = action.meta.arg.more ? 'loadingMore' : 'loading';
      })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.status = 'idle';
        state.items = action.payload.append ? [...state.items, ...action.payload.items] : action.payload.items;
        state.nextCursor = action.payload.nextCursor;
      })
      .addCase(fetchNotifications.rejected, (state) => {
        state.status = 'failed';
      })
      .addCase(markNotificationRead.fulfilled, (state, action) => {
        const target = state.items.find((item) => item.id === action.payload);
        if (target && !target.isRead) {
          target.isRead = true;
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        }
      })
      .addCase(markAllNotificationsRead.fulfilled, (state) => {
        state.items.forEach((item) => {
          item.isRead = true;
        });
        state.unreadCount = 0;
      });
  },
});

export const { resetNotifications } = notificationSlice.actions;
export const notificationReducer = notificationSlice.reducer;
