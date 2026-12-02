import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { API_PATHS } from '@/config/constants';
import { toApiError } from '@/lib/errors';
import { authClient, refreshSession } from '@/lib/http';
import { tokenStore } from '@/lib/tokenStore';
import { isMfaChallenge } from '@/types/api';

const initialState = {
  status: 'idle',
  profile: null,
  sessionEndReason: null,
  loginError: null,
  mfa: null,
  pendingEnrolment: null,
};

const toFailure = (error) => {
  const apiError = toApiError(error);
  return { status: apiError.status, code: apiError.code, message: apiError.message };
};

/** Restores a session on page load using the httpOnly refresh cookie. Runs once. */
export const bootstrapSession = createAsyncThunk('auth/bootstrap', async () => (await refreshSession()).profile, {
  condition: (_arg, { getState }) => getState().auth.status === 'idle',
});

export const login = createAsyncThunk('auth/login', async (credentials, { rejectWithValue }) => {
  try {
    const { data } = await authClient.post(API_PATHS.login, credentials);
    if (!isMfaChallenge(data.data)) tokenStore.set(data.data.accessToken);
    return data.data;
  } catch (error) {
    return rejectWithValue(toFailure(error));
  }
});

/** Completes sign-in with a Google ID token or a recovery code. */
export const verifyMfa = createAsyncThunk('auth/verifyMfa', async (factor, { getState, rejectWithValue }) => {
  const challenge = getState().auth.mfa;
  if (!challenge)
    return rejectWithValue({ status: 401, code: 'MFA_CHALLENGE_INVALID', message: 'No sign-in in progress' });
  try {
    const { data } = await authClient.post(API_PATHS.mfaVerify, {
      mfaToken: challenge.mfaToken,
      ...factor,
    });
    tokenStore.set(data.data.accessToken);
    return data.data;
  } catch (error) {
    return rejectWithValue(toFailure(error));
  }
});

export const logout = createAsyncThunk('auth/logout', async () => {
  try {
    const token = tokenStore.get();
    await authClient.post(API_PATHS.logout, {}, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
  } catch {
    // Signing out locally must work even when the server is unreachable.
  } finally {
    tokenStore.clear();
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionRefreshed(state, action) {
      state.status = 'authenticated';
      state.profile = action.payload;
    },
    sessionExpired(state) {
      state.status = 'unauthenticated';
      state.profile = null;
      state.sessionEndReason = 'expired';
    },
    clearLoginError(state) {
      state.loginError = null;
    },
    /** Back to the password step, for example when the user picks "use a different account". */
    cancelMfa(state) {
      state.mfa = null;
      state.loginError = null;
    },
    /** The user confirmed they stored the recovery codes: let the held-back session through. */
    finishEnrolment(state) {
      if (!state.pendingEnrolment) return;
      state.status = 'authenticated';
      state.profile = state.pendingEnrolment.profile;
      state.pendingEnrolment = null;
      state.mfa = null;
      state.sessionEndReason = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(bootstrapSession.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(bootstrapSession.fulfilled, (state, action) => {
        state.status = 'authenticated';
        state.profile = action.payload;
      })
      .addCase(bootstrapSession.rejected, (state) => {
        state.status = 'unauthenticated';
      })
      .addCase(login.pending, (state) => {
        state.loginError = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        if (isMfaChallenge(action.payload)) {
          const { mfaToken, nonce, enrolled, googleClientId } = action.payload;
          state.mfa = { mfaToken, nonce, enrolled, googleClientId };
          return;
        }
        state.status = 'authenticated';
        state.profile = action.payload.profile;
        state.sessionEndReason = null;
      })
      .addCase(login.rejected, (state, action) => {
        state.loginError = action.payload ?? { status: 0, code: 'UNKNOWN', message: 'Login failed' };
      })
      .addCase(verifyMfa.pending, (state) => {
        state.loginError = null;
      })
      .addCase(verifyMfa.fulfilled, (state, action) => {
        const { profile, recoveryCodes } = action.payload;
        if (recoveryCodes) {
          state.pendingEnrolment = { profile, recoveryCodes };
          return;
        }
        state.status = 'authenticated';
        state.profile = profile;
        state.mfa = null;
        state.sessionEndReason = null;
      })
      .addCase(verifyMfa.rejected, (state, action) => {
        const failure = action.payload ?? { status: 0, code: 'UNKNOWN', message: 'Verification failed' };
        state.loginError = failure;
        // An expired challenge cannot be answered any more: start over at the password step.
        if (failure.code === 'MFA_CHALLENGE_INVALID') state.mfa = null;
      })
      .addCase(logout.fulfilled, (state) => {
        state.status = 'unauthenticated';
        state.profile = null;
        state.sessionEndReason = 'signedOut';
      });
  },
});

export const { sessionRefreshed, sessionExpired, clearLoginError, cancelMfa, finishEnrolment } = authSlice.actions;
export const authReducer = authSlice.reducer;
