import axios from 'axios';
import { API_ERROR_CODES, API_PATHS, TOKEN_REFRESH_HINT_HEADER } from '@/config/constants';
import { env } from '@/config/env';

import { toApiError } from './errors';
import { tokenStore } from './tokenStore';

const REQUEST_TIMEOUT_MS = 30_000;
const ROTATION_RETRY_DELAY_MS = 300;
const MAX_ROTATION_RETRIES = 2;
const EXPIRED_SESSION_CODES = ['TOKEN_INVALID', 'TOKEN_MISSING', 'SESSION_REVOKED'];

const baseConfig = {
  baseURL: env.apiBaseUrl,
  withCredentials: true, // sends the httpOnly refresh cookie to /auth/* only (cookie path is scoped by the backend)
  timeout: REQUEST_TIMEOUT_MS,
  headers: { 'Content-Type': 'application/json' },
};

/** No interceptors: a failing login/refresh must never trigger another refresh. */
export const authClient = axios.create(baseConfig);
/** Client for every authenticated API call. Adds the bearer token and transparently renews it. */
const http = axios.create(baseConfig);

let handlers = { onSessionRefreshed: () => undefined, onSessionExpired: () => undefined };

/** Called once at startup by the store, which keeps this module free of a Redux import cycle. */
export const configureSessionHandlers = (next) => {
  handlers = next;
};

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const requestRefresh = async (attempt = 0) => {
  try {
    const response = await authClient.post(API_PATHS.refresh, {});
    tokenStore.set(response.data.data.accessToken);
    return response.data.data;
  } catch (error) {
    const apiError = toApiError(error);
    // Another tab rotated the cookie a moment ago; the browser now holds the new one, so asking again succeeds.
    if (apiError.code === API_ERROR_CODES.refreshTokenRotated && attempt < MAX_ROTATION_RETRIES) {
      await delay(ROTATION_RETRY_DELAY_MS);
      return requestRefresh(attempt + 1);
    }
    throw apiError;
  }
};

let inflightRefresh = null;

/** Single-flight: concurrent 401s and background hints all share one refresh request. */
export const refreshSession = () => {
  inflightRefresh ??= requestRefresh()
    .then((session) => {
      handlers.onSessionRefreshed(session);
      return session;
    })
    .finally(() => {
      inflightRefresh = null;
    });
  return inflightRefresh;
};

http.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (response) => {
    // The server says this token is close to expiry: renew in the background so the user never hits a 401.
    if (response.headers[TOKEN_REFRESH_HINT_HEADER] === 'true') {
      refreshSession().catch(() => undefined);
    }
    return response;
  },
  async (error) => {
    const apiError = toApiError(error);
    const original = error.config;

    if (original && !original._retried && apiError.status === 401 && apiError.code === API_ERROR_CODES.tokenExpired) {
      original._retried = true;
      try {
        await refreshSession();
      } catch (refreshError) {
        const failure = toApiError(refreshError);
        if (failure.status === 401 || failure.status === 403) handlers.onSessionExpired();
        throw failure;
      }
      return http(original); // the request interceptor attaches the new token
    }

    if (apiError.status === 401 && EXPIRED_SESSION_CODES.includes(apiError.code)) {
      handlers.onSessionExpired();
    }
    throw apiError;
  },
);

export const apiGet = async (url, params, signal) => (await http.get(url, { params, signal })).data.data;

export const apiGetPage = async (url, params, signal) => {
  const { data } = await http.get(url, { params, signal });
  return { items: data.data, nextCursor: data.meta?.nextCursor ?? null, total: data.meta?.total };
};

export const apiPost = async (url, body) => (await http.post(url, body)).data.data;

export const apiPut = async (url, body) => (await http.put(url, body)).data.data;

export const apiPatch = async (url) => {
  await http.patch(url);
};

export const apiDelete = async (url) => {
  await http.delete(url);
};
